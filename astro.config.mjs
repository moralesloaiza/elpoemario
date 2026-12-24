// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { fechasPorRuta } from './scripts/sitemap-lastmod.mjs';
import pagefind from 'astro-pagefind';
import remarkBreaks from 'remark-breaks';
import rehypeExternalLinks from 'rehype-external-links';

// https://astro.build/config
// <lastmod> del sitemap: fecha_actualizada (o fecha) de cada ficha.
const LASTMOD = fechasPorRuta([
  ['./src/content/poemas', '/poemas'],
  ['./src/content/entradas', '/entradas'],
]);

export default defineConfig({
  site: 'https://elpoemario.com',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      // /buscar/ es una SERP (resultados de búsqueda), no contenido
      // indexable. Se excluye del sitemap para evitar que Google la
      // rastree como página de contenido.
      // /frases/ es una página sin listar (noindex): tampoco se anuncia.
      filter: (page) => !page.endsWith('/buscar/') && !page.endsWith('/frases/'),
      serialize(item) {
        const ruta = decodeURI(new URL(item.url).pathname);
        const lastmod = LASTMOD.get(ruta);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    pagefind(),
  ],
  markdown: {
    remarkPlugins: [remarkBreaks],
    // Global: every external http(s) link in any markdown body (poemas,
    // entradas, curator notes, fixed pages) opens in a new tab. Internal
    // and mailto links are untouched.
    rehypePlugins: [
      [rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }],
    ],
  },
});