import 'server-only';
import type { DiscreteFacet, Facet, FacetOption, Selection } from '@/lib/utils/filter-query';

/** What a product offers the filters. */
export type Matchable = {
  brand: string;
  colour: string;
  sizes: string[];
  amount: number;
  sale: boolean;
  marks: { kind: string; label: string }[];
  details: Record<string, string>;
};

const COLOUR_WORDS: Record<string, RegExp> = {
  BLACK: /black|noir|schwarz/,
  BROWN: /brown|chocolate|cognac|coffee|camel|tan\b|mocha|chestnut/,
  BEIGE: /beige|cream|sand|taupe|ecru|stone|nude|vanilla/,
  GRAY: /gr[ae]y|ash|charcoal|anthracite|slate/,
  WHITE: /white|ivory|offwhite/,
  BLUE: /blue|navy|denim|royal|indigo/,
  PETROL: /petrol|teal/,
  TURQUOISE: /turquoise|aqua|mint/,
  GREEN: /green|khaki/,
  OLIVE: /olive/,
  YELLOW: /yellow|mustard|lemon/,
  ORANGE: /orange|rust|coral/,
  RED: /red|burgundy|bordeaux|scarlet|wine|cherry/,
  PINK: /pink|rose|magenta|fuchsia|blush/,
  PURPLE: /purple|lilac|lavender|violet|mauve/,
  GOLD: /gold/,
  SILVER: /silver/,
  MULTICOLORED: /multi/,
};

// biome-ignore-start lint/style/useNamingConvention: these keys are the facet keys in the saved listing files
const DETAILS: Record<string, string[]> = {
  upper_materials: ['upper material', 'outer fabric material', 'outer material', 'material'],
  heel_forms: ['heel type'],
  shoe_toecaps: ['shoe tip'],
  shoe_widths: ['shoe width'],
  patterns: ['pattern'],
  sleeves: ['sleeve length'],
  lengths: ['length'],
  fit_taxonomies: ['fit'],
  shapes: ['shape'],
  trouser_rises: ['rise'],
  shirt_collars: ['collar', 'neckline'],
  shoe_fasteners: ['fastening'],
  fillings: ['lining', 'inner material'],
  qualities: ['qualities'],
  sports: ['sport'],
  cushioning: ['cushioning'],
  stability: ['stability'],
};
const MEASURES: Record<string, string> = { shaft_heights: 'shaft height' };
// biome-ignore-end lint/style/useNamingConvention: only the facet keys above
const HEEL_HEIGHTS: Record<string, string> = { xs: 'flat/ultra low', s: 'low', m: 'medium', l: 'high' };
const SAME: Record<string, string> = {
  wide: 'large',
  'faux leather': 'imitation leather',
  'synthetic material': 'synthetic',
  loose: 'relaxed',
};

function norm(s: string): string {
  let t = s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\d+(\.\d+)?\s*%/g, ' ')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (length|fit)$/, '');
  if (/[^s]s$/.test(t)) t = t.slice(0, -1);
  return SAME[t] ?? t;
}
const valuesOf = (detail: string) =>
  detail
    .split(/,|\/|\band\b/)
    .map(norm)
    .filter(Boolean);
function namesValue(option: FacetOption, values: string[]): boolean {
  return option.label
    .split('/')
    .map(norm)
    .some((o) => o && values.some((v) => v === o || (/[\s-]/.test(o) && v.includes(o))));
}

const inches = (s: string) => {
  const m = s.match(/(\d+(\.\d+)?)\s*"/);
  return m ? Number(m[1]) : null;
};
function rangeOf(label: string): [number, number] | null {
  const n = [...label.matchAll(/(\d+(\.\d+)?)\s*"/g)].map((m) => Number(m[1]));
  if (!n.length) return null;
  if (/\b(under|to)\b/i.test(label) && n.length === 1) return [-Infinity, n[0]!];
  if (/\bover\b/i.test(label) && n.length === 1) return [n[0]!, Infinity];
  return n.length >= 2 ? [n[0]!, n[1]!] : null;
}

type Test = (p: Matchable) => boolean;

function optionTests(f: DiscreteFacet): ((o: FacetOption) => Test) | null {
  switch (f.key) {
    case 'brands':
      return (o) => {
        const names = new Set(
          [o.label, ...(o.children ?? []).map((c) => f.options.find((x) => x.key === c)?.label ?? '')].map((n) =>
            n.toLowerCase(),
          ),
        );
        return (p) => names.has(p.brand.toLowerCase());
      };
    case 'colors':
      return (o) => (p) => COLOUR_WORDS[o.key]?.test(p.colour) ?? false;
    case 'sizes':
      return (o) => {
        const l = o.label.toLowerCase();
        return (p) => p.sizes.some((z) => z.toLowerCase() === l);
      };
    case 'heel_heights':
      return (o) => (p) => p.details['heel height'] === HEEL_HEIGHTS[o.uriKey];
    case 'campaigns':
      return (o) => (p) =>
        p.marks.some((x) => x.kind === 'CAMPAIGN' && x.label.toLowerCase() === o.label.toLowerCase());
  }
  if (DETAILS[f.key]) {
    const labels = DETAILS[f.key];
    return (o) => (p) => labels!.some((l) => p.details[l] !== undefined && namesValue(o, valuesOf(p.details[l])));
  }
  if (MEASURES[f.key]) {
    const label = MEASURES[f.key];
    return (o) => {
      const r = rangeOf(o.label);
      return (p) => {
        const v = p.details[label!] === undefined ? null : inches(p.details[label!]!);
        return r !== null && v !== null && v >= r[0] && v <= r[1];
      };
    };
  }
  return null;
}

function toggleTest(key: string): Test | null {
  if (key === 'sales') return (p) => p.sale;
  if (key === 'top_rated') return (p) => p.marks.some((x) => x.kind === 'TOP_RATED');
  if (key === 'exclusive') return (p) => p.marks.some((x) => x.kind === 'EXCLUSIVE');
  return null;
}

function chosenTest(f: Facet, sel: Selection): Test | null {
  if (f.type === 'range') {
    const r = sel.range[f.key];
    return r ? (p) => p.amount >= r[0] && p.amount <= r[1] : null;
  }
  if (f.type === 'toggle') return sel.toggles.includes(f.key) ? toggleTest(f.key) : null;
  const keys = sel.values[f.key];
  const tests = optionTests(f);
  if (!keys?.length || !tests) return null;
  const each = f.options.filter((o) => keys.includes(o.key)).map(tests);
  return (p) => each.some((t) => t(p));
}

type Narrowing = { key: string; test: Test };

function narrowings(sel: Selection, facets: Facet[]): Narrowing[] {
  const out: Narrowing[] = [];
  for (const f of facets) {
    const test = chosenTest(f, sel);
    if (test) out.push({ key: f.key, test });
  }
  return out;
}

/** Anything chosen (the order doesn't count). */
export const anyChosen = (sel: Selection) =>
  Object.values(sel.values).some((v) => v.length) || Object.keys(sel.range).length > 0 || sel.toggles.length > 0;

/** The products that pass every chosen filter. */
export function matching<T extends Matchable>(pool: T[], sel: Selection, facets: Facet[]): T[] {
  const tests = narrowings(sel, facets);
  return tests.length ? pool.filter((p) => tests.every((t) => t.test(p))) : pool;
}

/**
 * The filters as the page offers them with this choice: each filter's options
 * cut to those some product has under the other filters, and filters with none
 * left dropped. Nothing chosen: the filters as they are.
 */
export function offered(pool: Matchable[], sel: Selection, facets: Facet[]): Facet[] {
  if (!anyChosen(sel)) return facets;
  const tests = narrowings(sel, facets);
  return facets.flatMap((f): Facet[] => {
    if (f.type !== 'discrete') return [f];
    const optionTest = optionTests(f);
    if (!optionTest) return [f];
    const others = pool.filter((p) => tests.every((t) => t.key === f.key || t.test(p)));
    const chosen = sel.values[f.key] ?? [];
    let options: FacetOption[];
    if (f.key === 'brands') {
      const names = new Set(others.map((p) => p.brand.toLowerCase()));
      const has = new Set(f.options.filter((o) => names.has(o.label.toLowerCase())).map((o) => o.key));
      options = f.options.filter(
        (o) => chosen.includes(o.key) || has.has(o.key) || (o.children ?? []).some((c) => has.has(c)),
      );
    } else if (f.key === 'sizes') {
      const labels = new Set(others.flatMap((p) => p.sizes.map((z) => z.toLowerCase())));
      options = f.options.filter((o) => chosen.includes(o.key) || labels.has(o.label.toLowerCase()));
    } else options = f.options.filter((o) => chosen.includes(o.key) || others.some(optionTest(o)));
    return options.length ? [{ ...f, options }] : [];
  });
}
