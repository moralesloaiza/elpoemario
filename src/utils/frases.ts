import { getCollection } from 'astro:content';
import { z } from 'astro/zod';
import datos from '../data/frases.json';

// Frases de la «Frase del día» (pie de página) y de /frases/. Se editan en el panel,
// en «Frases»; el orden de la lista es el orden en que salen.

// Decap guarda los campos opcionales vacíos como "" o null.
const opcional = z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z.string().trim().optional(),
);

const esquema = z.array(
  z.object({
    texto: z.string().trim().min(1),
    autor: z.string().min(1),
    poema: opcional,
    procedencia: opcional,
    activa: z.boolean().default(true),
  }),
);

export interface Frase {
  /** Párrafos ya entrecomillados; dentro de cada uno, un salto de línea es un verso. */
  parrafos: string[];
  /** «Autor, procedencia» o «Autor, «Título del poema»». */
  firma: string;
  /** Ruta del poema de origen, si está publicado. */
  href?: string;
}

async function cargarFrases(): Promise<Frase[]> {
  const autores = new Map((await getCollection('autores')).map((a) => [a.id, a.data.nombre]));
  const poemas = new Map((await getCollection('poemas')).map((p) => [p.id, p.data]));

  return esquema
    .parse(datos.frases)
    .filter((f) => f.activa)
    .map((f) => {
      const donde = `src/data/frases.json, frase «${f.texto.slice(0, 40)}…»`;
      const nombre = autores.get(f.autor);
      if (!nombre) throw new Error(`${donde}: no existe el autor "${f.autor}".`);

      const poema = f.poema ? poemas.get(f.poema) : undefined;
      if (f.poema && !poema) throw new Error(`${donde}: no existe el poema "${f.poema}".`);
      if (poema && poema.autor.id !== f.autor) {
        throw new Error(`${donde}: el poema "${f.poema}" no es de "${f.autor}".`);
      }

      const procedencia = poema ? `«${poema.titulo}»` : f.procedencia;
      return {
        parrafos: `«${f.texto}»`.split(/\r?\n\s*\n/).map((p) => p.trim()),
        firma: [nombre, procedencia].filter(Boolean).join(', '),
        href: poema && !poema.borrador ? `/poemas/${f.poema}/` : undefined,
      };
    });
}

let cargadas: Promise<Frase[]> | undefined;

/** Frases activas, en el orden de la lista. Se cargan una sola vez por
    compilación: las pide el pie de cada página. */
export function getFrases(): Promise<Frase[]> {
  if (import.meta.env.DEV) return cargarFrases();
  return (cargadas ??= cargarFrases());
}
