// lastmod para el sitemap (@astrojs/sitemap no lo calcula solo).
//
// Se ejecuta al cargar astro.config.mjs, donde aún no existe astro:content,
// así que lee el frontmatter a mano: para cada ficha toma `fecha_actualizada`
// o, si no hay, `fecha` (formato AAAA-MM-DD). Devuelve un Map
// «/<ruta>/<id>/» → fecha ISO. Las páginas sin fecha quedan sin lastmod.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';


function fechaDe(texto) {
  const fm = texto.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return null;
  const act = fm[1].match(/^fecha_actualizada:\s*["']?(\d{4}-\d{2}-\d{2})/m);
  if (act) return act[1];
  const pub = fm[1].match(/^fecha:\s*["']?(\d{4}-\d{2}-\d{2})/m);
  return pub ? pub[1] : null;
}

/**
 * @param {Array<[string, string]>} colecciones pares [carpeta de contenido, prefijo de URL]
 * @returns {Map<string, string>}
 */
export function fechasPorRuta(colecciones) {
  const mapa = new Map();
  for (const [carpeta, prefijo] of colecciones) {
    for (const archivo of readdirSync(carpeta)) {
      if (!/\.mdx?$/.test(archivo)) continue;
      const fecha = fechaDe(readFileSync(join(carpeta, archivo), 'utf8'));
      if (!fecha) continue;
      const id = archivo.replace(/\.mdx?$/, '');
      mapa.set(`${prefijo}/${id}/`, new Date(`${fecha}T00:00:00Z`).toISOString());
    }
  }
  return mapa;
}
