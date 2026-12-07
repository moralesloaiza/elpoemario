// Single source of truth for content taxonomy.
//
// Formas (tipos), movimientos, temas y motivos viven en
// src/data/vocabulario/*.json, editables desde el panel (sección
// «Vocabulario»), que también alimenta los selectores de los poemas. Cada valor
// tiene slug (lo que se guarda en el poema y forma la URL), nombre visible y
// una definición breve. El orden del archivo es el orden en el panel.
//
// Para añadir un valor basta con crearlo en Vocabulario. Quitar o renombrar el
// slug de uno que ya usa algún poema rompe la compilación (a propósito): hay que
// corregir antes esos poemas y, si cambia una URL publicada, añadir la
// redirección en public/_redirects.
//
// Nacionalidades y lenguas siguen aquí, junto con su selector en
// public/admin/config.yml.

import tiposJson from '../data/vocabulario/tipos.json';
import movimientosJson from '../data/vocabulario/movimientos.json';
import temasJson from '../data/vocabulario/temas.json';
import motivosJson from '../data/vocabulario/motivos.json';

export interface ValorVocabulario {
  slug: string;
  nombre: string;
  definicion?: string;
}

const SLUG_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Valida un archivo de vocabulario y devuelve sus slugs como tupla no vacía
// (la forma que pide z.enum). Falla la compilación con un mensaje claro si hay
// slugs repetidos, mal formados o valores sin nombre.
function cargar(eje: string, json: { valores: ValorVocabulario[] }): [string, ...string[]] {
  const valores = json?.valores ?? [];
  if (valores.length === 0) {
    throw new Error(`Vocabulario «${eje}»: la lista está vacía.`);
  }
  const vistos = new Set<string>();
  for (const v of valores) {
    if (!v.slug || !SLUG_VALIDO.test(v.slug)) {
      throw new Error(
        `Vocabulario «${eje}»: slug no válido «${v.slug ?? ''}». Usa minúsculas sin tildes ni eñes, con guion como separador.`,
      );
    }
    if (vistos.has(v.slug)) {
      throw new Error(`Vocabulario «${eje}»: el slug «${v.slug}» está repetido.`);
    }
    if (!v.nombre || !v.nombre.trim()) {
      throw new Error(`Vocabulario «${eje}»: el valor «${v.slug}» no tiene nombre visible.`);
    }
    vistos.add(v.slug);
  }
  return valores.map((v) => v.slug) as [string, ...string[]];
}

function nombres(json: { valores: ValorVocabulario[] }): Record<string, string> {
  return Object.fromEntries(json.valores.map((v) => [v.slug, v.nombre]));
}

function definiciones(json: { valores: ValorVocabulario[] }): Record<string, string> {
  return Object.fromEntries(json.valores.map((v) => [v.slug, v.definicion ?? '']));
}

// ── Slug arrays ─────────────────────────────────────────────────────────────

export const TIPOS = cargar('Formas', tiposJson);
export const MOVIMIENTOS = cargar('Movimientos', movimientosJson);
export const TEMAS = cargar('Temas', temasJson);
export const MOTIVOS = cargar('Motivos', motivosJson);

// Author country. Stored verbatim in `autores.nacionalidad` (proper noun, with
// accents). The /nacionalidades/<slug>/ URL slug is derived in templates (PR 3).
export const NACIONALIDADES = [
  'España', 'Venezuela', 'Colombia', 'México', 'Cuba', 'Argentina',
  'Uruguay', 'Perú', 'Chile', 'Ecuador', 'Siria', 'Puerto Rico', 'Nicaragua',
  'Panamá',
] as const;

// Original language, for authors who wrote outside Castilian. Optional.
export const LENGUAS = ['catalán', 'árabe'] as const;

// ── Derived types ───────────────────────────────────────────────────────────

export type Tipo = string;
export type Movimiento = string;
export type Tema = string;
export type Motivo = string;
export type Nacionalidad = typeof NACIONALIDADES[number];
export type Lengua = typeof LENGUAS[number];

// ── Slug → display name maps ────────────────────────────────────────────────

export const TIPOS_DISPLAY: Record<Tipo, string> = nombres(tiposJson);
export const MOVIMIENTOS_DISPLAY: Record<Movimiento, string> = nombres(movimientosJson);
export const TEMAS_DISPLAY: Record<Tema, string> = nombres(temasJson);
export const MOTIVOS_DISPLAY: Record<Motivo, string> = nombres(motivosJson);

// Definiciones breves (pueden estar vacías). El sitio aún no las muestra; se
// leen y se editan en el panel.
export const TIPOS_DEFINICION: Record<Tipo, string> = definiciones(tiposJson);
export const MOVIMIENTOS_DEFINICION: Record<Movimiento, string> = definiciones(movimientosJson);
export const TEMAS_DEFINICION: Record<Tema, string> = definiciones(temasJson);
export const MOTIVOS_DEFINICION: Record<Motivo, string> = definiciones(motivosJson);

// País → gentilicio plural. Section heading on /nacionalidades/ (PR 3).
export const NACIONALIDADES_DISPLAY: Record<Nacionalidad, string> = {
  'España': 'españoles',
  'Venezuela': 'venezolanos',
  'Colombia': 'colombianos',
  'México': 'mexicanos',
  'Cuba': 'cubanos',
  'Argentina': 'argentinos',
  'Uruguay': 'uruguayos',
  'Perú': 'peruanos',
  'Chile': 'chilenos',
  'Ecuador': 'ecuatorianos',
  'Siria': 'sirios',
  'Puerto Rico': 'puertorriqueños',
  'Nicaragua': 'nicaragüenses',
  'Panamá': 'panameños',
};

// Stored value is lowercase; capitalize at sentence/heading start in templates.
export const LENGUAS_DISPLAY: Record<Lengua, string> = {
  'catalán': 'Catalán',
  'árabe': 'Árabe',
};

// ── URL bases for taxonomy index pages ──────────────────────────────────────

export const URL_TIPOS = '/tipos';
export const URL_MOVIMIENTOS = '/movimientos';
export const URL_TEMAS = '/temas';
export const URL_MOTIVOS = '/motivos';
export const URL_NACIONALIDADES = '/nacionalidades';

// ── Slug + century helpers (author grouping, PR 3) ──────────────────────────

export const URL_SIGLOS = '/siglos';

// "No birth year" bucket on /siglos/. Catches authors with absent `nacimiento`
// AND the sentinel `nacimiento: 0` (e.g. flora-delmis).
export const SIGLO_SIN_FECHA_SLUG = 'sin-fecha';
export const SIGLO_SIN_FECHA_LABEL = 'Sin fecha / Tradición anónima';

// Country name → URL slug. Strips diacritics, lowercases, spaces → hyphen.
// 'España' → 'espana', 'Puerto Rico' → 'puerto-rico'. Inverse is rebuilt in
// templates by mapping over NACIONALIDADES (no reverse table stored).
export function paisASlug(pais: Nacionalidad): string {
  return pais
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-');
}

// Century of an author's *activity* (not birth). Order of precedence:
//   1. Explicit `siglo` field (editorial override), when set.
//   2. Otherwise derived: century of min(nacimiento + 30, muerte). The +30
//      offset approximates the author's mature/active period; `muerte` caps it
//      so a short-lived poet is never pushed past their death year. `Math.ceil`
//      keeps the convention (year 1900 is XIX, not XX).
//   3. No `siglo` and no usable `nacimiento` → null ("sin fecha" group).
export function sigloDeAutor(data: {
  siglo?: number | null;
  nacimiento?: number | null;
  muerte?: number | null;
}): number | null {
  if (data.siglo && data.siglo >= 1) return data.siglo;
  if (!data.nacimiento || data.nacimiento < 1) return null;
  const muerte = data.muerte && data.muerte >= 1 ? data.muerte : Infinity;
  return Math.ceil(Math.min(data.nacimiento + 30, muerte) / 100);
}

// Integer → uppercase Roman numeral (standard subtractive algorithm). Used for
// century labels/slugs: intARomano(19) → 'XIX'; slug is the lowercase form.
export function intARomano(n: number): string {
  const tabla: Array<[number, string]> = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let resto = n;
  let out = '';
  for (const [valor, simbolo] of tabla) {
    while (resto >= valor) {
      out += simbolo;
      resto -= valor;
    }
  }
  return out;
}