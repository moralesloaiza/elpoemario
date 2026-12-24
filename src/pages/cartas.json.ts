import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

// Cartas publicadas que llevan referencia. Lo lee cada hora el Worker
// workers/envios para avisar al lector: estar en esta lista significa que la
// carta ya está en línea. No contiene datos personales.
export const GET: APIRoute = async () => {
  const cartas = await getCollection(
    'entradas',
    ({ data }) => !data.borrador && data.tipo === 'correspondencia' && !!data.referencia,
  );
  return new Response(
    JSON.stringify(cartas.map((c) => ({ referencia: c.data.referencia, ruta: `/entradas/${c.id}/` }))),
    { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
  );
};
