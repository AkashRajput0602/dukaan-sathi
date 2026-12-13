/** Reads spoken numbers in Hindi, Marathi, Kannada and English, in native or Latin script. */
import { CURRENCY, normalizeDigits } from '../services/ai/ruleParser.js';
import { normalizeUnit } from '../domain/units.js';

const seq = (text) => Object.fromEntries(text.split(' ').map((w, i) => [w, i + 1]));
const WORDS = {
  ...seq('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'),
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, half: 0.5,
  ...seq('एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'),
  पाँच: 5, छः: 6, पन्द्रह: 15, आधा: 0.5, आधे: 0.5, पाव: 0.25, डेढ़: 1.5, डेढ: 1.5, ढाई: 2.5,
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, pach: 5, paach: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15,
  bees: 20, bis: 20, pachis: 25, pachees: 25, pacchis: 25, tees: 30, chalis: 40, chalees: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90, aadha: 0.5, adha: 0.5, paav: 0.25, dedh: 1.5, dhai: 2.5, dhaai: 2.5,
  दोन: 2, पाच: 5, सहा: 6, नऊ: 9, दहा: 10, अकरा: 11, बारा: 12, पंधरा: 15, वीस: 20, पंचवीस: 25, चाळीस: 40, पन्नास: 50, पंचाहत्तर: 75, ऐंशी: 80, नव्वद: 90, अर्धा: 0.5, अर्धी: 0.5, दीड: 1.5, अडीच: 2.5,
  don: 2, saha: 6, daha: 10, vees: 20, vis: 20, panchvis: 25, pannas: 50, ardha: 0.5, deed: 1.5, adich: 2.5,
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9, ಹತ್ತು: 10, ಹನ್ನೆರಡು: 12, ಹದಿನೈದು: 15, ಇಪ್ಪತ್ತು: 20, ಇಪ್ಪತ್ತೈದು: 25, ಮೂವತ್ತು: 30, ನಲವತ್ತು: 40, ಐವತ್ತು: 50, ಅರವತ್ತು: 60, ಎಪ್ಪತ್ತು: 70, ಎಂಬತ್ತು: 80, ತೊಂಬತ್ತು: 90, ಅರ್ಧ: 0.5,
  ondu: 1, eradu: 2, mooru: 3, muru: 3, naalku: 4, nalku: 4, aidu: 5, aaru: 6, elu: 7, entu: 8, ombattu: 9, hattu: 10, hadinaidu: 15, ippattu: 20, ippattaidu: 25, moovattu: 30, nalavattu: 40, aivattu: 50,
};
const MULTIPLIERS = {
  hundred: 100, sau: 100, सौ: 100, शंभर: 100, शे: 100, shambhar: 100, ನೂರು: 100, ನೂರ: 100, nooru: 100,
  thousand: 1000, hazar: 1000, hazaar: 1000, hajar: 1000, k: 1000, हजार: 1000, हज़ार: 1000, ಸಾವಿರ: 1000, savira: 1000, saavira: 1000,
  lakh: 100000, lac: 100000, लाख: 100000, ಲಕ್ಷ: 100000,
};
const PREFIXES = { sadhe: 0.5, saadhe: 0.5, साढ़े: 0.5, साढे: 0.5, साडे: 0.5, sade: 0.5, sava: 0.25, sawa: 0.25, सवा: 0.25 }; // "sadhe teen" = 3.5
const toMap = (o) => new Map(Object.entries(o).map(([k, v]) => [k.normalize('NFC'), v]));
const W = toMap(WORDS), M = toMap(MULTIPLIERS), P = toMap(PREFIXES);

export const isCurrency = (w) => Boolean(w) && (w === '₹' || CURRENCY.some((c) => w.startsWith(c)));

// "do" is two, but also "give" (kar do) and the English verb; "saath" is sixty, but also "with".
const UNSURE = new Set(['do', 'दो', 'saath', 'don']);
const VERBS = new Set(['kar', 'jod', 'likh', 'daal', 'dal', 'bana', 'hata', 'de', 'bata', 'badal', 'कर', 'जोड़', 'लिख', 'डाल', 'बना', 'हटा', 'दे', 'बता', 'बदल']);
const NOT_AFTER = new Set(['i', 'we', 'you', 'not', 'any', 'it', 'the', 'ke', 'के']);
function wordValue(t, i) {
  const w = t[i];
  if (!W.has(w)) return null;
  if (!UNSURE.has(w)) return W.get(w);
  const next = t[i + 1];
  if (next && (normalizeUnit(next) || M.has(next) || isCurrency(next))) return W.get(w);
  if (w === 'saath') return null;
  return next && !VERBS.has(t[i - 1]) && !NOT_AFTER.has(next) ? W.get(w) : null;
}

const tokenize = (raw) => normalizeDigits(String(raw ?? '').normalize('NFC')).toLowerCase()
  .replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1').replace(/₹/g, ' ₹ ').replace(/\/-/g, ' ').replace(/\brs\.?(?=\s|\d|$)/g, ' ₹ ')
  .replace(/(\d)(?=[^\d.,\s])/gu, '$1 ').replace(/([^\d.\s])(?=\d)/gu, '$1 ').replace(/\.(?!\d)/g, ' ')
  .replace(/[,;:!?।'"()/-]+/g, ' ').trim().split(/\s+/).filter(Boolean);

/** Reads the longest number starting at i, or null. "2 hazar 500" → 2500, "twenty five" → 25, "dhai hazar" → 2500. */
function numberAt(t, start) {
  const prefix = P.get(t[start]) ?? 0;
  let j = prefix ? start + 1 : start;
  let total = 0, cur = null, started = false, scaled = false;
  for (; j < t.length; j++) {
    const digit = /^\d+(\.\d+)?$/.test(t[j]);
    const v = digit ? Number(t[j]) : wordValue(t, j);
    if (v != null) {
      const addsUnits = cur != null && !digit && cur % 100 >= 20 && cur % 10 === 0 && v >= 1 && v < 10;
      const addsToHundred = cur != null && cur >= 100 && cur % 100 === 0 && scaled && v >= 1 && v < 100;
      if (cur != null && !addsUnits && !addsToHundred) break;
      if (cur == null && total > 0 && v >= 1000) break;
      cur = (cur ?? 0) + v;
    } else if (M.has(t[j]) && (started || t[j] !== 'k')) {
      const base = (cur ?? 1) + (total === 0 && !scaled ? prefix : 0);
      if (M.get(t[j]) === 100) cur = base * 100;
      else { total += base * M.get(t[j]); cur = null; }
      scaled = true;
    } else if (!(t[j] === 'and' && cur >= 100 && wordValue(t, j + 1) != null)) break;
    started = true;
  }
  if (!started) return null;
  return { num: Math.round((total + (cur ?? 0) + (scaled ? 0 : prefix)) * 1000) / 1000, next: j };
}

/** Tokens where numbers are merged: [{ w }] for words, [{ num }] for numbers. */
export function readTokens(raw) {
  const t = tokenize(raw);
  const out = [];
  for (let i = 0; i < t.length;) {
    const n = numberAt(t, i);
    if (n) { out.push({ num: n.num }); i = n.next; } else { out.push({ w: t[i] }); i++; }
  }
  return out;
}
export const spokenNumbers = (text) => readTokens(text).filter((x) => x.num != null).map((x) => x.num);

const EACH = new Set(['each', 'per', 'prati', 'har', 'rate', 'bhav', 'bhaav', 'hisaab', 'hisab', 'प्रति', 'हर', 'भाव', 'रेट', 'हिसाब', 'दराने', 'प्रमाणे', 'ಪ್ರತಿ', 'ದರ', 'ತಲಾ', 'prathi']);
const OF = new Set(['ka', 'ki', 'ke', 'का', 'की', 'के', 'ला', 'ಗೆ']);

/** Sorts each spoken number into quantity, unit price or total, using the words around it. */
export function readValues(raw) {
  const t = readTokens(raw);
  const v = { quantities: [], unitPrice: null, total: null, bare: [] };
  for (let i = 0; i < t.length; i++) {
    if (t[i].num == null) continue;
    const n = t[i].num, next = t[i + 1]?.w, prev = t[i - 1]?.w;
    if (next === '%' || next === 'percent') continue;
    const money = prev === '₹' || isCurrency(next);
    if (!money && next) {
      // "20 kilo", or "2 Maggi packets" where the unit follows the product name
      let k = i + 1;
      while (k < i + 4 && t[k]?.w && !normalizeUnit(t[k].w) && !isCurrency(t[k].w) && !EACH.has(t[k].w)) k++;
      const unit = k < i + 4 && t[k]?.w ? normalizeUnit(t[k].w) : null;
      if (unit) { v.quantities.push({ n, unit }); continue; }
    }
    // words up to the next number, without the currency word itself
    const after = []; for (let k = i + 1; k < t.length && k < i + 6 && t[k].w; k++) if (!isCurrency(t[k].w)) after.push(t[k].w);
    const before = []; for (let k = i - 1; k >= 0 && k > i - 4 && t[k].w; k--) if (!isCurrency(t[k].w)) before.push(t[k].w);
    const kaEk = money && (OF.has(after[0]) && after.length === 1 && t[i + 3]?.num === 1); // "12 rupaye ka ek"
    const rate = after.some((w) => EACH.has(w)) || before.some((w) => EACH.has(w)) || (money && normalizeUnit(after[0])) || kaEk;
    if (rate) { v.unitPrice ??= n; if (kaEk) i += 3; }
    else if (money) v.total ??= n;
    else if (prev === 'at' && v.quantities.length) v.unitPrice ??= n;
    else v.bare.push(n);
  }
  if (v.bare.length && !v.quantities.length && (v.total != null || v.unitPrice != null)) v.quantities.push({ n: v.bare.shift(), unit: null }); // "2 Maggi 28 rupaye"
  if (v.bare.length && v.quantities.length && v.total == null && v.unitPrice == null) v.total = v.bare.shift(); // "5 kilo chawal 350 mein"
  return v;
}
