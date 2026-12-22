// Títulos y descripciones para buscadores (<title> y meta description).
//
// Funciones puras, sin imports de Astro, para que se puedan probar aisladas.
// Patrón de búsqueda real: la gente busca «[título] de [autor]», así que el
// <title> de cada ficha lleva el autor; la marca se sacrifica antes que el
// autor cuando el título se haría demasiado largo para la página de resultados.

const MARCA = 'El Poemario';

// Longitud a partir de la cual Google suele cortar el <title> (~60 caracteres).
const TITULO_MAX = 60;

// Id de la ficha de autor que agrupa la poesía de autoría desconocida.
const ID_ANONIMO = 'anonimo';

export function conMarca(base: string): string {
  const completo = `${base} · ${MARCA}`;
  return completo.length > TITULO_MAX ? base : completo;
}

/** «[Título], de [Autor] · El Poemario» (sin marca si pasa de ~60 caracteres). */
export function tituloPoema(titulo: string, autorId: string, autorNombre: string): string {
  if (autorId === ID_ANONIMO) return conMarca(`${titulo}, poema anónimo`);
  return conMarca(`${titulo}, de ${autorNombre}`);
}

/**
 * Meta description de un poema: el resumen, precedido de «Poema de [Autor].»
 * cuando el resumen no nombra ya al autor. Se separa con punto (y no con dos
 * puntos) para no tener que pasar a minúscula la primera palabra del resumen.
 */
export function descripcionPoema(
  resumen: string | undefined,
  autorId: string,
  autorNombre: string,
): string {
  if (!resumen) {
    return autorId === ID_ANONIMO
      ? 'Poema anónimo, en El Poemario.'
      : `Poema de ${autorNombre}, en El Poemario.`;
  }
  if (autorId === ID_ANONIMO) return /anónim/i.test(resumen) ? resumen : `Poema anónimo. ${resumen}`;
  if (resumen.includes(autorNombre)) return resumen;
  return `Poema de ${autorNombre}. ${resumen}`;
}

/** «Poemas de [Autor] · El Poemario». Sin poemas (p. ej., solo traductor), solo el nombre. */
export function tituloAutor(autorId: string, nombre: string, numPoemas: number): string {
  if (numPoemas === 0) return `${nombre} · ${MARCA}`;
  if (autorId === ID_ANONIMO) return conMarca('Poemas anónimos');
  return conMarca(`Poemas de ${nombre}`);
}

/**
 * Meta description de un autor: su descripción (la misma del Person del
 * JSON-LD) y el número de poemas, en letras porque abre la oración (RAE).
 */
export function descripcionAutor(
  nombre: string,
  descripcion: string | undefined,
  numPoemas: number,
): string {
  const base = descripcion ?? `Poemas de ${nombre}, en El Poemario.`;
  if (numPoemas === 0) return base;
  const cuenta = numPoemas === 1 ? 'Un poema' : `${mayuscula(cardinal(numPoemas))} poemas`;
  const separador = /[.!?…»"]$/.test(base.trim()) ? ' ' : '. ';
  return `${base.trim()}${separador}${cuenta} en El Poemario.`;
}

function mayuscula(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const UNIDADES = [
  '', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete',
  'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés',
  'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = [
  '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos',
  'seiscientos', 'setecientos', 'ochocientos', 'novecientos',
];

/**
 * Cardinal en letras (1–999), con apócope ante sustantivo masculino
 * («veintiún poemas», «treinta y un poemas»). Fuera de rango, en cifras.
 */
export function cardinal(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) return String(n);
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c > 0) partes.push(CENTENAS[c]);
  if (resto > 0) {
    if (resto < 30) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u === 0 ? DECENAS[d] : `${DECENAS[d]} y ${UNIDADES[u]}`);
    }
  }
  return partes.join(' ');
}
