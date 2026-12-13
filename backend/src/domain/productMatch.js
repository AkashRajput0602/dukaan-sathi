import { CATALOGUE } from './catalogue.js';

const strip = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f\u093c]/g, '').normalize('NFC');

/** Lowercase, no punctuation, single spaces. Keeps Indic vowel signs (they are marks, not letters). */
export const simplify = (s) => strip(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');

/** Folds common spelling variation in romanised Indian words: "cheeni" = "chini", "daal" = "dal". */
export const phonetic = (s) => simplify(s)
  .replace(/aa+/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|uu+/g, 'u').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/z/g, 'j')
  .replace(/([a-z])\1+/g, '$1').replace(/n\b/g, '');

export function distance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}
const similarity = (a, b) => 1 - distance(a, b) / Math.max(a.length, b.length, 1);

const namesOf = (p) => [p.name, ...(p.aliases ?? [])];
const unique = (list) => [...new Map(list.map((p) => [String(p._id ?? p.key), p])).values()];
const catalogueFor = (key) => CATALOGUE.find((c) => c.aliases.some((a) => simplify(a) === key) || simplify(c.name) === key)
  ?? CATALOGUE.find((c) => c.aliases.some((a) => /^[a-z ]+$/.test(a) && phonetic(a) === phonetic(key)));

/**
 * Resolves a spoken name against this shop's products: exact, alias, normalised spelling, partial, then fuzzy.
 * @returns { status: 'matched'|'ambiguous'|'unknown', product?, candidates, method?, catalogue? }
 */
export function matchProduct(spoken, products) {
  const key = simplify(spoken);
  if (!key) return { status: 'unknown', candidates: [] };
  const done = (list, method) => (list.length === 1 ? { status: 'matched', product: list[0], candidates: [], method } : { status: 'ambiguous', candidates: list.slice(0, 5), method });

  let hits = unique(products.filter((p) => simplify(p.name) === key));
  if (hits.length) return done(hits, 'exact');
  hits = unique(products.filter((p) => (p.aliases ?? []).some((a) => simplify(a) === key)));
  if (hits.length) return done(hits, 'alias');
  const ph = phonetic(key);
  hits = unique(products.filter((p) => namesOf(p).some((n) => phonetic(n) === ph)));
  if (hits.length) return done(hits, 'normalized');

  // A known staple ("wheat") must never be absorbed by a different product that merely contains the word ("Wheat flour").
  const staple = catalogueFor(key);
  if (staple) {
    hits = unique(products.filter((p) => p.catalogueKey === staple.key));
    if (hits.length) return done(hits, 'alias');
    const related = unique(products.filter((p) => !p.catalogueKey && namesOf(p).some((n) => simplify(n).split(' ').some((w) => staple.aliases.includes(w)))));
    return related.length ? { status: 'ambiguous', candidates: related.slice(0, 5), method: 'related', catalogue: staple } : { status: 'unknown', candidates: [], catalogue: staple };
  }

  const words = ph.split(' ');
  hits = unique(products.filter((p) => namesOf(p).some((n) => { const w = phonetic(n).split(' '); return words.every((x) => w.includes(x)); })));
  if (hits.length) return done(hits, 'partial');

  const scored = products.map((p) => ({ p, s: Math.max(...namesOf(p).map((n) => {
    const t = phonetic(n);
    return Math.max(similarity(ph, t), words.length === 1 && ph.length >= 4 ? Math.max(...t.split(' ').map((w) => similarity(ph, w))) - 0.03 : 0);
  })) })).filter((x) => x.s >= 0.74).sort((a, b) => b.s - a.s);
  if (scored.length) {
    const best = scored.filter((x) => scored[0].s - x.s < 0.08);
    return done(best.map((x) => x.p), 'fuzzy');
  }
  return { status: 'unknown', candidates: [] };
}

/** Finds the longest product name or alias mentioned inside a sentence. Longest wins: "gehu ka atta" is flour, not wheat. */
export function findMention(sentence, products) {
  const tokens = simplify(sentence).split(' ').filter(Boolean);
  const entries = [...products.flatMap(namesOf), ...CATALOGUE.flatMap((c) => [c.name, ...c.aliases])];
  const exact = new Set(entries.map(simplify));
  const loose = new Set(entries.filter((n) => /^[\x00-\x7f]+$/.test(n)).map(phonetic).filter((n) => n.length >= 3));
  // Also accept a single distinctive word of a packaged product: "Maggi" for "Maggi Masala Noodles".
  const wordsOf = new Map();
  for (const p of products) for (const w of new Set(simplify(p.name).split(' '))) if (w.length >= 4 && !/\d/.test(w)) wordsOf.set(w, (wordsOf.get(w) ?? 0) + 1);
  const size = Math.min(tokens.length, 6);
  for (const test of [(s) => exact.has(s), (s) => loose.has(phonetic(s))]) {
    for (let n = size; n >= 1; n--) for (let i = 0; i + n <= tokens.length; i++) {
      const s = tokens.slice(i, i + n).join(' ');
      if (test(s)) return s;
    }
  }
  return tokens.find((t) => wordsOf.has(t)) ?? null;
}
