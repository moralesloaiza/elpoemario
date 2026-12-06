// Sitewide constants. Used by Header, Footer, JSON-LD, BaseHead-equivalent
// invocations, and the home hero. Single source of truth for the public
// identity strings y para los pocos valores de encuadre compartidos.

export const SITE_TITLE = 'El Poemario';
export const SITE_DESCRIPTION =
  'Antología digital de poesía en español. Sonetos, silvas, romances y verso libre, con ilustración Art Déco nocturna.';

// Spotify show for the home "El Poemario en voz alta" podcast card. Fixed
// site identity (like the footer), not per-entry content. Linked externally,
// not embedded: a show embed is heavy and clashes with the sober home.
export const SPOTIFY_SHOW_URL = 'https://open.spotify.com/show/033mtWcyHN6Z3STTh0xL0m';

// Cuenta oficial de Instagram, enlazada en la portada junto a Spotify.
export const INSTAGRAM_URL = 'https://www.instagram.com/elpoemario.oficial/';

// Foco vertical por defecto de los RETRATOS de autor cuando hacen de hero, en %
// desde el borde superior. Distinto del default del componente (8, pensado para
// las ilustraciones de poemas y entradas): en un retrato la cabeza está más
// centrada y admite recortar algo más por arriba. Vive aquí porque hay dos
// sitios que renderizan un retrato a toda sangre —la ficha del autor y la
// portada, cuando el destacado es un autor— y deben coincidir.
export const FOCO_RETRATO = 15;
// Clave PÚBLICA (site key) del widget Turnstile del formulario /colaborar/enviar/.
// La clave secreta va solo en el Worker workers/envios (wrangler secret).
// El valor de abajo es la clave de PRUEBA de Cloudflare (siempre «pasa» en el
// navegador, pero el Worker la rechaza): sustituirla por la real antes de publicar.
export const TURNSTILE_SITE_KEY = '1x00000000000000000000AA';

// Endpoint del Worker que recibe el formulario (misma origen que el sitio).
export const ENVIOS_ENDPOINT = '/api/envios';
