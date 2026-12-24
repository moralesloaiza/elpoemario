# elpoemario-envios

Worker de Cloudflare que recibe los formularios de [/colaborar/enviar/](https://elpoemario.com/colaborar/enviar/) (envío de poemas) y de [/correspondencia/](https://elpoemario.com/correspondencia/) (cartas, con `tipo=carta`) y los reenvía por correo al buzón del equipo. El envío solo existe en el correo que llega, con una excepción: el correo de quien autoriza publicar su carta (abajo).

Vive aparte del sitio porque Cloudflare Pages Functions no admite el binding `send_email`.

## Requisitos (una sola vez)

1. **Email Routing** activo en `elpoemario.com` (ya lo está para `contacto@`). La dirección a la que llegarán los envíos debe figurar como *destination address* verificada.
2. **Turnstile**: en el panel de Cloudflare, *Turnstile → Add widget*, dominio `elpoemario.com`, modo *Managed*. Copia la *site key* en `TURNSTILE_SITE_KEY` de `src/consts.ts` del sitio y guarda la *secret key* como secreto del Worker (abajo).

## Despliegue

```
cd workers/envios
npx wrangler login
npx wrangler secret put TURNSTILE_SECRET   # secret key de Turnstile
npx wrangler secret put DESTINO            # dirección de destino verificada
npx wrangler deploy
```

La ruta `elpoemario.com/api/envios` queda servida por el Worker; el resto del dominio lo sigue sirviendo Pages.

## Aviso al lector cuando se publica su carta

1. Si el lector autoriza publicar, el Worker guarda su correo en KV bajo una referencia al azar (`carta-…`) y la incluye en el mensaje que llega al buzón.
2. Al preparar la entrada, esa referencia va en el campo `referencia`. **El correo del lector nunca va al repositorio.**
3. Cada hora el Worker lee [/cartas.json](https://elpoemario.com/cartas.json), que solo contiene cartas publicadas. Si encuentra una referencia pendiente, envía el aviso con Resend y borra el correo de KV.

Si una carta no se publica, su correo caduca en KV a los doce meses. Para borrarlo antes (p. ej., si el lector lo pide), elimina su referencia en *Storage & databases → KV*.

### Configuración desde el panel (una sola vez)

1. **Resend**: crea la cuenta, añade el dominio `elpoemario.com` (solo envío; **no actives *Receiving***, que competiría con Email Routing) y crea una clave con permiso *Sending access*.
2. **KV**: crea un almacén llamado `elpoemario-avisos`.
3. **Worker `elpoemario-envios`**:
   - *Bindings*: KV namespace, variable `AVISOS`, almacén `elpoemario-avisos`.
   - Variables de texto: `REMITENTE_AVISOS` = `cartas@elpoemario.com` y `RESPUESTAS` = `contacto@elpoemario.com`.
   - Secreto: `RESEND_API_KEY`, con la clave de Resend.
   - *Trigger events*: Cron `17 * * * *`.
   - Código: sustitúyelo por el de `src/index.js`.

Sin el almacén, las cartas siguen llegando y el mensaje indica que hay que avisar a mano.

## Prueba rápida

Tras desplegar, envía el formulario con un texto de prueba. Si falla, `npx wrangler tail` muestra el error.
