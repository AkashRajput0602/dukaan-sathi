import dictionary from './dictionary.json';
import { ROWS } from './strings.js';

/** English text is the key. dictionary.json comes from VoiceLedger; strings.js adds Hindi, Marathi and Kannada for the new screens. */
const dictionaries = structuredClone(dictionary);
for (const [en, hi, mr, kn] of ROWS) { (dictionaries.hi ??= {})[en] = hi; (dictionaries.mr ??= {})[en] = mr; (dictionaries.kn ??= {})[en] = kn; }

let current = 'en';
const lookup = (key, language) => (language === 'en' ? key : dictionaries[language]?.[key] ?? key);
/** For sentences with values in them: t('{name} is low', { name }). */
export const t = (text, vars = {}) => lookup(text, current).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
export const setLanguage = (l) => { current = l; };

/** Remembers each node's English text, so switching language never depends on guessing it back from a translation. */
const seen = new WeakMap();
function translate(node, slot, value, language) {
  const slots = seen.get(node) ?? {};
  const source = slots[slot]?.shown === value ? slots[slot].source : value;
  const key = source.trim();
  const shown = key ? source.replace(key, () => lookup(key, language)) : source;
  slots[slot] = { source, shown }; seen.set(node, slots);
  return shown;
}
const isProtected = (el) => !el || Boolean(el.closest('textarea,[contenteditable="true"],[data-no-translate]'));

export function applyPageLanguage(root, language) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim() || isProtected(n.parentElement)) continue;
    const next = translate(n, 'text', n.nodeValue, language);
    if (next !== n.nodeValue) n.nodeValue = next;
  }
  for (const attr of ['placeholder', 'title', 'aria-label']) root.querySelectorAll('[' + attr + ']').forEach((el) => {
    if (isProtected(el)) return;
    const value = el.getAttribute(attr), next = translate(el, attr, value, language);
    if (next !== value) el.setAttribute(attr, next);
  });
}
