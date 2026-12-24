// Worker de los formularios del sitio (elpoemario.com/api/envios):
// «Envíanos un poema» (/colaborar/enviar/) y «Escríbenos» (/correspondencia/,
// con tipo=carta). Sin tipo, se trata como envío de poema (compatibilidad).
// 1. Acepta solo POST desde elpoemario.com.
// 2. Valida campos, trampa antispam (honeypot) y el token de Turnstile.
// 3. Envía un correo de texto plano al equipo con Reply-To del remitente.
// 4. Si el lector autoriza publicar su carta, guarda su correo en KV (AVISOS)
//    bajo una referencia al azar. Cada hora (scheduled) consulta
//    /cartas.json y, cuando la referencia aparece en una carta publicada,
//    avisa al lector con Resend y borra el correo de KV.
// Nada más se guarda: el resto solo existe en el correo que llega al buzón.
import { EmailMessage } from 'cloudflare:email';

const LIMITES = {
  nombre: 120,
  correo: 254,
  titulo: 200,
  autor: 160,
  procedencia: 400,
  firma: 120,
  texto: 20000,
  nota: 2000,
};

const LIMITES_CARTA = {
  firma: 120,
  correo: 254,
  asunto: 160,
  poema: 200,
  mensaje: 10000,
};

const MODOS = {
  real: 'nombre',
  seudonimo: 'seudónimo',
  anonimo: 'anónimo',
};

const CLASES = {
  propio: 'Poema propio',
  ajeno: 'Poema de otro autor',
  otro: 'Otro texto',
};

const json = (cuerpo, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

const limpiar = (v) =>
  typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim() : '';

// Las cabeceras no admiten saltos de línea (evita inyección de cabeceras).
const enLinea = (v) => v.replace(/\s+/g, ' ').trim();

const CORREO_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

function b64utf8(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

const palabraCodificada = (texto) => `=?UTF-8?B?${b64utf8(texto)}?=`;

const trocear76 = (s) => s.match(/.{1,76}/g)?.join('\r\n') ?? '';

async function verificarTurnstile(token, ip, secreto) {
  const cuerpo = { secret: (secreto || '').trim(), response: token };
  if (ip) cuerpo.remoteip = ip;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const res = await r.json().catch(() => ({}));
  if (res.success !== true) {
    // Solo estado, códigos de error y host: nunca el token ni la clave.
    console.error('Turnstile rechazado:', r.status, JSON.stringify(res['error-codes']), 'host:', res.hostname, 'longitud clave:', cuerpo.secret.length);
  }
  return res.success === true;
}

async function enviarCorreo(env, { asunto, nombre, correo, lineas, errorEnvio }) {
  const dominio = env.REMITENTE.split('@')[1];
  const mime = [
    `From: ${palabraCodificada('Formulario de El Poemario')} <${env.REMITENTE}>`,
    `To: <${env.DESTINO}>`,
    `Reply-To: ${palabraCodificada(enLinea(nombre))} <${enLinea(correo)}>`,
    `Subject: ${palabraCodificada(asunto)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${dominio}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    trocear76(b64utf8(lineas.join('\n').replace(/\n/g, '\r\n'))),
  ].join('\r\n');

  try {
    await env.CORREO.send(new EmailMessage(env.REMITENTE, env.DESTINO, mime));
  } catch (e) {
    console.error('Fallo al enviar el correo:', e && e.message);
    return json({ ok: false, error: errorEnvio }, 502);
  }
  return json({ ok: true });
}

async function comprobarTurnstile(entrada, request, env) {
  const token = limpiar(entrada.get('cf-turnstile-response'));
  const ip = request.headers.get('CF-Connecting-IP');
  return Boolean(token) && (await verificarTurnstile(token, ip, env.TURNSTILE_SECRET));
}

// ---- Aviso al lector cuando se publica su carta ----

const PREFIJO_REF = 'carta-';
const DOCE_MESES = 365 * 24 * 60 * 60; // segundos; plazo de /privacidad/
const MAX_AVISOS = 10; // por ejecución; el resto espera a la hora siguiente

// Guarda el correo y devuelve la referencia. Si falta el almacén o falla,
// devuelve null: la carta debe llegar aunque no haya aviso automático.
async function guardarAviso(env, correo) {
  if (!env.AVISOS) return null;
  const azar = crypto.getRandomValues(new Uint8Array(8));
  const ref = PREFIJO_REF + [...azar].map((b) => b.toString(16).padStart(2, '0')).join('');
  try {
    await env.AVISOS.put(ref, correo, { expirationTtl: DOCE_MESES });
    return ref;
  } catch (e) {
    console.error('No se pudo guardar el aviso:', e && e.message);
    return null;
  }
}

async function borrarAviso(env, ref) {
  try {
    await env.AVISOS.delete(ref);
  } catch (e) {
    console.error('No se pudo borrar el aviso', ref, e && e.message);
  }
}

async function enviarAviso(env, ref, correo, url) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
      'Content-Type': 'application/json',
      'User-Agent': 'elpoemario-envios',
      // Si el envío salió pero no se pudo borrar de KV, el reintento no
      // duplica el correo (Resend recuerda la clave 24 horas).
      'Idempotency-Key': ref,
    },
    body: JSON.stringify({
      from: `El Poemario <${env.REMITENTE_AVISOS}>`,
      to: [correo],
      reply_to: env.RESPUESTAS,
      subject: '¡Tu carta se ha publicado!',
      text: `¡Tu carta se ha publicado!\n\n¡Léela aquí!\n${url}\n\nGracias por escribirnos.\nEl Poemario`,
      html: `<p>¡Tu carta se ha publicado!</p><p><a href="${url}">¡Léela aquí!</a></p><p>Gracias por escribirnos.<br>El Poemario</p>`,
    }),
  });
  if (!r.ok) {
    const res = await r.json().catch(() => ({}));
    // Solo estado y tipo de error: nunca el correo del lector.
    console.error('Resend rechazó el aviso', ref, r.status, res.name);
  }
  return r.ok;
}

async function avisarPublicadas(env) {
  if (!env.AVISOS || !env.RESEND_API_KEY) {
    console.error('Avisos sin configurar: falta AVISOS o RESEND_API_KEY.');
    return;
  }
  const pendientes = new Set();
  let cursor;
  do {
    const pagina = await env.AVISOS.list({ prefix: PREFIJO_REF, cursor });
    for (const { name } of pagina.keys) pendientes.add(name);
    cursor = pagina.list_complete ? undefined : pagina.cursor;
  } while (cursor);
  if (!pendientes.size) return;

  // La lista la genera el build del sitio: lo que aparece ya está en línea.
  const r = await fetch(`${env.SITE_URL}/cartas.json?t=${Date.now()}`);
  if (!r.ok) {
    console.error('No se pudo leer cartas.json:', r.status);
    return;
  }
  const publicadas = (await r.json()).filter((c) => pendientes.has(c.referencia));

  for (const { referencia, ruta } of publicadas.slice(0, MAX_AVISOS)) {
    try {
      const url = new URL(ruta, env.SITE_URL).href;
      const pagina = await fetch(url, { method: 'HEAD' });
      if (!pagina.ok) {
        console.error('La carta aún no responde:', referencia, pagina.status);
        continue;
      }
      const correo = await env.AVISOS.get(referencia);
      if (correo && (await enviarAviso(env, referencia, correo, url))) {
        await borrarAviso(env, referencia);
      }
    } catch (e) {
      // Un fallo no debe impedir los demás avisos; se reintenta en una hora.
      console.error('Fallo al avisar', referencia, e && e.message);
    }
  }
}

const ERROR_TURNSTILE = 'No pudimos verificar que no eres un robot. Recarga la página e inténtalo de nuevo.';

// Carta de un lector (/correspondencia/). La autorización para publicar es opcional.
async function procesarCarta(entrada, request, env) {
  const d = {};
  for (const campo of Object.keys(LIMITES_CARTA)) d[campo] = limpiar(entrada.get(campo));
  for (const campo of ['firma', 'correo', 'asunto', 'poema']) d[campo] = enLinea(d[campo]);
  const modo = MODOS[limpiar(entrada.get('modo'))] ? limpiar(entrada.get('modo')) : 'real';
  if (modo === 'anonimo') d.firma = 'Un lector';
  const publicar = entrada.get('publicar') === 'si';

  const errores = [];
  if (!d.firma) errores.push('Falta tu firma.');
  if (!CORREO_RE.test(d.correo)) errores.push('El correo no es válido.');
  if (!d.asunto) errores.push('Falta el asunto.');
  if (!d.mensaje) errores.push('Falta el mensaje.');
  for (const [campo, max] of Object.entries(LIMITES_CARTA)) {
    if (d[campo].length > max) errores.push(`El campo «${campo}» supera ${max} caracteres.`);
  }
  if (entrada.get('privacidad') !== 'si') errores.push('Falta aceptar la política de privacidad.');
  if (errores.length) return json({ ok: false, error: errores.join(' ') }, 422);

  if (!(await comprobarTurnstile(entrada, request, env))) {
    return json({ ok: false, error: ERROR_TURNSTILE }, 403);
  }

  const ref = publicar ? await guardarAviso(env, d.correo) : null;

  const lineas = [
    `Firma: ${d.firma} (${MODOS[modo]})`,
    `Correo: ${d.correo}`,
  ];
  if (d.poema) lineas.push(`Poema referido: ${d.poema}`);
  lineas.push(
    `Autoriza publicar la carta: ${publicar ? 'sí' : 'no'}`,
    ...(ref ? [`Referencia para el aviso (campo «referencia» de la entrada): ${ref}`] : []),
    ...(publicar && !ref ? ['Sin aviso automático: al publicarla, avisa al lector a mano.'] : []),
    `Fecha: ${new Date().toISOString()}`,
    '',
    '— Carta —',
    '',
    d.mensaje,
    '',
    '—',
    'El remitente aceptó la política de privacidad (https://elpoemario.com/privacidad/).',
  );

  const respuesta = await enviarCorreo(env, {
    asunto: `[El Poemario · Carta] ${d.asunto}`,
    nombre: d.firma,
    correo: d.correo,
    lineas,
    errorEnvio: 'No pudimos enviar tu carta. Inténtalo más tarde o escríbenos a contacto@elpoemario.com.',
  });
  // Sin carta en el buzón no habrá nada que avisar.
  if (ref && !respuesta.ok) await borrarAviso(env, ref);
  return respuesta;
}

export default {
  async scheduled(_evento, env) {
    await avisarPublicadas(env);
  },

  async fetch(request, env) {
    if (request.method !== 'POST') {
      return json({ ok: false, error: 'Método no permitido.' }, 405);
    }

    const origen = request.headers.get('Origin');
    if (origen !== env.SITE_URL) {
      return json({ ok: false, error: 'Origen no permitido.' }, 403);
    }

    let entrada;
    try {
      entrada = await request.formData();
    } catch {
      return json({ ok: false, error: 'Solicitud no válida.' }, 400);
    }

    // Honeypot: los humanos no ven este campo. Si viene relleno, fingimos éxito.
    if (limpiar(entrada.get('web'))) return json({ ok: true });

    if (limpiar(entrada.get('tipo')) === 'carta') return procesarCarta(entrada, request, env);

    const d = {};
    for (const campo of Object.keys(LIMITES)) d[campo] = limpiar(entrada.get(campo));
    // Campos de una sola línea: sin saltos (van también en cabeceras del correo).
    for (const campo of ['nombre', 'correo', 'titulo', 'autor', 'firma']) d[campo] = enLinea(d[campo]);
    const clase = limpiar(entrada.get('clase'));

    const errores = [];
    if (!d.nombre) errores.push('Falta tu nombre.');
    if (!CORREO_RE.test(d.correo)) errores.push('El correo no es válido.');
    if (!CLASES[clase]) errores.push('Indica qué tipo de texto envías.');
    if (!d.titulo) errores.push('Falta el título.');
    if (clase === 'ajeno' && !d.autor) errores.push('Falta el autor del poema.');
    if (!d.texto) errores.push('Falta el texto.');
    for (const [campo, max] of Object.entries(LIMITES)) {
      if (d[campo].length > max) errores.push(`El campo «${campo}» supera ${max} caracteres.`);
    }
    if (entrada.get('derechos') !== 'si') errores.push('Falta confirmar los derechos del texto.');
    if (entrada.get('privacidad') !== 'si') errores.push('Falta aceptar la política de privacidad.');
    if (errores.length) return json({ ok: false, error: errores.join(' ') }, 422);

    if (!(await comprobarTurnstile(entrada, request, env))) {
      return json({ ok: false, error: ERROR_TURNSTILE }, 403);
    }

    const lineas = [
      `Tipo: ${CLASES[clase]}`,
      `Título: ${d.titulo}`,
    ];
    if (clase === 'ajeno') {
      lineas.push(`Autor: ${d.autor}`);
      if (d.procedencia) lineas.push(`Procedencia: ${d.procedencia}`);
    } else if (d.firma) {
      lineas.push(`Firma para publicar: ${d.firma}`);
    }
    lineas.push(
      '',
      `Enviado por: ${d.nombre} <${d.correo}>`,
      `Fecha: ${new Date().toISOString()}`,
      '',
      '— Texto —',
      '',
      d.texto,
    );
    if (d.nota) lineas.push('', '— Nota del remitente —', '', d.nota);
    lineas.push(
      '',
      '—',
      'El remitente declaró tener derecho a enviar el texto, autorizó su publicación',
      'y aceptó la política de privacidad (https://elpoemario.com/privacidad/).',
      'Si no se publica, borrar este correo a los doce meses.',
    );

    const asunto = `[El Poemario · Envío] ${enLinea(d.titulo)}`;
    return enviarCorreo(env, { asunto, nombre: d.nombre, correo: d.correo, lineas, errorEnvio: 'No pudimos enviar tu texto. Inténtalo más tarde o escríbenos a contacto@elpoemario.com.' });
  },
};
