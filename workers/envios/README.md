# elpoemario-envios

Worker de Cloudflare que recibe los formularios de [/colaborar/enviar/](https://elpoemario.com/colaborar/enviar/) (envío de poemas) y de [/correspondencia/](https://elpoemario.com/correspondencia/) (cartas, con `tipo=carta`) y los reenvía por correo al buzón del equipo. No guarda datos: el envío solo existe en el correo que llega.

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

## Prueba rápida

Tras desplegar, envía el formulario con un texto de prueba. Si falla, `npx wrangler tail` muestra el error.
