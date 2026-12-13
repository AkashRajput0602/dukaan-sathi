/**
 * Built-in intent parser for Hindi, Marathi, Kannada, English and mixed speech (native or Latin script).
 * Keyword rules, not an AI model. It is the fallback when no AI key is set or the AI service fails.
 */
import { STEMS, extractCustomerName, has, normalizeDigits } from '../services/ai/ruleParser.js';
import { normalizeUnit } from '../domain/units.js';
import { findMention } from '../domain/productMatch.js';
import { addDaysKey } from '../domain/time.js';
import { isCurrency, readTokens, readValues, spokenNumbers } from './numbers.js';

// \b only works for Latin letters, so Indic keywords are matched as plain substrings (they are stems).
const K = {
  last: /\b(last|previous|pichl[aie]|pichhl[aie]|aakhri|akhri|magch[aie]|shevatch[aie]|hindina|koneya)\b|पिछल|आखिरी|आख़िरी|मागच|मागील|शेवटच|ಹಿಂದಿನ|ಕೊನೆಯ|ಕಳೆದ/u,
  wrong: /\b(nahi|nahin|not|wrong|galat|correct|correction|change|badlo|badal|sudhar\w*|instead|tappu|alla|chuk\w*)\b|नहीं|नही|नाही|नव्हे|नव्हत|गलत|ग़लत|सुधार|बदल|चूक|चुक|दुरुस्त|ತಪ್ಪು|ಅಲ್ಲ|ಬದಲ/u,
  cancel: /\b(cancel|delete|undo|remove|reverse|hata\w*|radd|mitao|mita)\b|रद्द|हटा|मिटा|काढून टाक|ರದ್ದು|ಅಳಿಸ|ತೆಗೆದುಹಾಕ/u,
  entry: /\b(entry|transaction|record|purchase|sale|expense|bikri|kharidi?|kharch\w*|vikri|kharedi)\b|एंट्री|नोंद|बिक्री|विक्री|खरीद|खरेदी|खर्च|ನಮೂದು|ಮಾರಾಟ|ಖರೀದಿ|ಖರ್ಚು/u,
  question: /\?|\b(how|what|which|who|show|tell|kitn[aie]|kya|kaun\w*|kaise|batao|bata|dikhao|kiti|konat\w*|kay|sanga|eshtu|yavudu|yaava|helu|torisu)\b|कितन|क्या|कौन|बताओ|बताइए|दिखा|किती|कोणत|काय|सांग|दाखव|ಎಷ್ಟು|ಯಾವ|ಹೇಳ|ತೋರಿಸ|ಏನು/u,
  profit: /\b(profit|munafa|munaafa|nafa|kamai|kamaya|margin|labha|laabha|earn\w*)\b|मुनाफ|नफा|नफ़ा|कमाई|फायदा|ಲಾಭ/u,
  low: /\b(low stock|restock\w*|reorder|khatam|running out|out of stock|order karna|mangwana|kam (?:hai|ho|stock)|sampla|sampat|kadime)\b|खत्म|ख़त्म|कम (?:है|हो|स्टॉक)|मंगवाना|मंगाना है|संपल|संपत|कमी (?:आहे|झाल)|मागवा|ಕಡಿಮೆ|ಮುಗಿ|ತರಿಸ/u,
  best: /\b(best|top|most|sabse (?:zyada|jyada)|highest|jast|hecchu)\b|सबसे (?:ज्यादा|ज़्यादा|अधिक)|सर्वात जास्त|सर्वाधिक|ಹೆಚ್ಚು/u,
  sales: /\b(sales?|sold|bikri|bik[aie]|becha|vikri|maarata|marata)\b|बिक्री|बिका|बिके|बेचा|विक्री|विकल|ಮಾರಾಟ/u,
  expense: /\b(expenses?|kharch\w*|spent|kharchu)\b|खर्च|ख़र्च|ಖರ್ಚು|ವೆಚ್ಚ/u,
  summary: /\b(summary|hisa+b|report|overview|saransh|varadi)\b|सारांश|हिसाब|रिपोर्ट|अहवाल|ವರದಿ|ಸಾರಾಂಶ|ಲೆಕ್ಕ/u,
  stock: /\b(stock|bach[aie]|left|remaining|available|shillak|uralay|uliday?|ulidide|ide)\b|बचा|बची|बचे|स्टॉक|शिल्लक|उरल|आहे|ಉಳಿ|ಇದೆ|ಸ್ಟಾಕ್/u,
  buy: /\b(add|added|bought|buy|purchased?|kharid\w*|khareed\w*|kharedi\w*|aay[aei]|aagaya|mangay[aei]|mangwaya|liy[aei]|laya|laaya|jod\w*|daal|ghetl\w*|aanl\w*|aala|aale|banthu|bandide|bandithu|serisu)\b|खरीद|ख़रीद|खरेदी|आया|आए|आयी|मंगाया|मंगवाया|लिया|लिए|लाया|जोड़|घेतल|आणल|आला|आले|आली|विकत घे|ಖರೀದಿ|ಬಂದ|ಸೇರಿಸ|ತಂದ|ಕೊಂಡ/u,
  sell: /\b(sold|sell|sale|bech\w*|bik[aie]|bikri|vikl\w*|vikri|maride|maaride|maridde|marata)\b|बेच|बिका|बिके|बिक्री|विकल|विकली|विकले|विक्री|ಮಾರಿ|ಮಾರಾಟ/u,
  damaged: /\b(damaged?|kharab|toot\w*|tut gaya|phenk\w*|sad gaya|spoil\w*|halagide|haalagide|waste)\b|खराब|ख़राब|टूट|सड़|फेंक|नासल|फुटल|ಹಾಳ|ಕೆಟ್ಟ/u,
  expired: /\b(expired?|expiry)\b|एक्सपायर|मुदत संपल|ಅವಧಿ/u,
  count: /\b(count|ginti|actual stock|set stock|stock (?:is|set|kar do|update))\b|गिनती|मोजणी|ಎಣಿಕೆ/u,
  opening: /\b(opening|shuruaati|pehle se|already have)\b|शुरुआती|ओपनिंग|सुरुवातीचा|ಆರಂಭಿಕ/u,
  create: /\b(new product|create product|naya (?:product|saman|item)|navin (?:product|vastu))\b|नया (?:प्रोडक्ट|उत्पाद|सामान|आइटम)|नवीन (?:उत्पादन|वस्तू|प्रोडक्ट)|ಹೊಸ ಉತ್ಪನ್ನ/u,
  generic: /\b(grocer\w*|saman|samaan|goods|items?|general|kirana)\b|सामान|किराना|किराणा|वस्तू|ಸಾಮಾನು|ದಿನಸಿ/u,
};
const CATEGORY = [
  ['Rent', /\b(rent|kiraya|kiraaya|bhada|bhaada|bhade|baadige|badige)\b|किराया|भाड़ा|भाडे|भाडं|ಬಾಡಿಗೆ/u],
  ['Electricity', /\b(electricity|electric|bijli|light bill|current bill|veej|vidyut)\b|बिजली|वीज|लाइट बिल|इलेक्ट्रिसिटी|ವಿದ್ಯುತ್|ಕರೆಂಟ್/u],
  ['Salary', /\b(salary|wages?|pagaar|pagar|tankhwah|tankha|majdoori|mazdoori|sambala)\b|वेतन|तनख्वाह|पगार|मजदूरी|मजुरी|ಸಂಬಳ|ಕೂಲಿ/u],
  ['Transportation', /\b(transport\w*|tempo|petrol|diesel|delivery|gaadi|freight|sagane|saagane)\b|ट्रांसपोर्ट|परिवहन|वाहतूक|टेम्पो|पेट्रोल|डीजल|डिझेल|गाड़ी|ಸಾರಿಗೆ|ಸಾಗಣೆ|ಪೆಟ್ರೋಲ್/u],
  ['Maintenance', /\b(repair\w*|maintenance|marammat|cleaning|safai|durusti)\b|मरम्मत|रिपेयर|सफाई|दुरुस्तीचा|देखभाल|ದುರಸ್ತಿ/u],
  ['Packaging', /\b(packaging|carry bags?|thaili|polythene|pishvi)\b|पैकेजिंग|थैली|पिशव|ಪ್ಯಾಕೇಜಿಂಗ್/u],
  ['Phone/internet', /\b(phone|mobile|recharge|internet|wifi)\b|फोन|फ़ोन|मोबाइल|मोबाईल|रिचार्ज|इंटरनेट|ಫೋನ್|ಮೊಬೈಲ್|ರೀಚಾರ್ಜ್/u],
];
export const expenseCategoryOf = (text) => CATEGORY.find(([, re]) => re.test(String(text).toLowerCase()))?.[0] ?? null;

const PERIOD = [
  ['yesterday', /\b(yesterday|kal|ninne)\b|(?:^|\s)कल(?:\s|$)|(?:^|\s)काल(?:\s|$|च)|ನಿನ್ನೆ/u],
  ['week', /\b(week|hafte|hafta|saptah|athavda|athavdyat|vaara|vara)\b|हफ्ते|हफ़्ते|सप्ताह|आठवड|ವಾರ/u],
  ['month', /\b(month|mahine|mahina|tingalu|tingala)\b|महीने|महिन|माह|ತಿಂಗಳ/u],
  ['today', /\b(today|aaj|indu|ivattu)\b|(?:^|\s)आज|ಇಂದು|ಇವತ್ತು/u],
];
const DAY_BEFORE = /day before yesterday|\b(parso|parson|parva|monne)\b|परसों|परवा|ಮೊನ್ನೆ/u;

const words = (s) => new Set(s.split(' ').map((w) => w.normalize('NFC')));
// Answers to "shall I write it down?". Saying "mat likho" is a no, so these are also allowed inside a no.
const WRITE = 'likh likho likhna likhiye lihi liha lihun thev theva bari bariri barko लिख लिखो लिखना लिखिए लिहा लिही लिहून ठेव ठेवा ಬರಿ ಬರೀರಿ ಬರೆಯಿರಿ ಬರೆದುಕೋ ಬರೆದುಕೊಳ್ಳಿ ಬರ್ಕೊಳ್ಳಿ';
const YES = words(`${WRITE} chalega chalel pakka चलेगा चालेल पक्का हौ ಆಯ್ತು ಹಾಂ ಹೂಂ`);
for (const w of words('haan ha han yes yeah yep ok okay theek thik sahi save confirm hoy barobar bilkul ji howdu haudu sari hanji हाँ हां हा जी ठीक सही होय हो बरोबर सेव कन्फर्म बिल्कुल ओके ಹೌದು ಸರಿ ಉಳಿಸಿ ಓಕೆ')) YES.add(w);
const NO = words('rahu राहू ಬೇಡಿ no nope nahi nahin nako cancel stop mat rehne raho beda illa chhodo नहीं नही नाही नको रद्द कैंसल कॅन्सल मत रहने छोड़ो ಬೇಡ ಇಲ್ಲ ರದ್ದು');
const FILLER = words('bhai bhaiya bhau anna भाई भैया भाऊ दे द्या ಅಣ್ಣ kar do karo hai ho kijiye it please maadi madi de dijiye है करो कर दो करा कीजिए दीजिए आहे ಮಾಡಿ');
const NO_FILLER = new Set([...FILLER, ...words(WRITE)]);
const simple = (t) => String(t ?? '').normalize('NFC').toLowerCase().replace(/[.,!?।]+/g, ' ').trim().split(/\s+/).filter(Boolean);
/** True only when every word is an answer word or a filler, so "nahi 25 kilo" is never read as a plain no. */
const answers = (t, set) => { const all = simple(t), w = all.length > 1 ? all.filter((x) => x !== 'na' && x !== 'ना') : all; return w.length > 0 && w.every((x) => set.has(x) || (set === NO ? NO_FILLER : FILLER).has(x)) && (w.some((x) => set.has(x)) || (set === YES && ['kar do', 'कर दो', 'ಮಾಡಿ'].includes(w.join(' ')))); };
export const isYes = (t) => answers(t, YES);
export const isNo = (t) => answers(t, NO) || /^(na+|ना)$/u.test(simple(t).join('')); // "kar do na" is a yes, so "na" counts only by itself
const plainText = (t) => String(t ?? '').normalize('NFC').toLowerCase();
/** "Badal do" and "hata do" agree to a change or a removal. For anything else they must not save. */
export const agreesToChange = (t, kind) => {
  const w = simple(t), verbs = kind === 'correction' || kind === 'adjustment' ? BADLO : kind === 'reversal' ? HATAO : null;
  return Boolean(verbs) && w.some((x) => verbs.has(x)) && w.every((x) => verbs.has(x) || YES.has(x) || FILLER.has(x));
};
const BADLO = words('badal badlo badla बदल बदलो बदला ಬದಲಾಯಿಸಿ ಬದಲಿಸಿ'), HATAO = words('hata hatao kadhun kadha taka tak हटा हटाओ काढून काढा टाका टाक ತೆಗೆದುಹಾಕಿ ತೆಗೆಯಿರಿ');
/** Answers to "the book shows only 3 kilo". */
export const isHadMore = (t) => /\b(zyada|jyada|jada|jast|jasti|jaasti|aur tha|had more|more)\b|ज़्यादा|ज्यादा|और था|जास्त|ಜಾಸ್ತಿ|ಹೆಚ್ಚು/u.test(plainText(t).replace(/\u0958|\u0959|\u095b/g, (c) => c.normalize('NFD')));
export const isJustThat = (t) => /\b(utna|utne|tevdh\w*|ashte|just that|only that|sell it|bech do)\b|उतना|उतने|तेवढ|बेच दो|विकून टाक|ಅಷ್ಟೇ/u.test(plainText(t));
export const isDontKnow = (t) => /pata nahi|nahi pata|malum nahi|maloom nahi|yaad nahi|don'?t know|not sure|mahit nahi|gottilla|पता नहीं|मालूम नहीं|याद नहीं|माहीत नाही|माहिती नाही|ಗೊತ್ತಿಲ್ಲ/u.test(String(t).toLowerCase());

/** "20 nahi, 25 kilo" means 25; "25 kg not 20" also means 25. */
function correctedValue(raw) {
  const t = readTokens(raw);
  const neg = t.findIndex((x) => x.w && K.wrong.test(x.w));
  const nums = t.map((x, i) => ({ ...x, i })).filter((x) => x.num != null);
  let chosen = nums.at(-1);
  if (neg >= 0 && nums.length > 1) chosen = (t[neg].w === 'not' ? nums.find((x) => x.i < neg) : nums.find((x) => x.i > neg)) ?? chosen;
  const near = [t[chosen.i + 1]?.w, t[chosen.i - 1]?.w].filter(Boolean);
  return { value: chosen.num, money: near.some(isCurrency), unit: near.map(normalizeUnit).find(Boolean) ?? null };
}

/** @returns the same shape an AI provider returns: { intent, language, confidence, entities } */
export function parseIntent(transcript, { today, productDocs = [], customers = [] } = {}) {
  const raw = String(transcript ?? '').trim();
  const text = normalizeDigits(raw.normalize('NFC')).toLowerCase();
  const v = readValues(raw);
  const hit = (k) => K[k].test(text);
  const product = findMention(raw, productDocs);
  const category = expenseCategoryOf(text);
  const numbers = spokenNumbers(raw);
  const period = DAY_BEFORE.test(text) ? null : PERIOD.find(([, re]) => re.test(text))?.[0] ?? null;
  const base = {
    product_name: product, quantity: v.quantities[0]?.n ?? null, unit: v.quantities[0]?.unit ?? null, unit_price: v.unitPrice, total_amount: v.total,
    transaction_date: DAY_BEFORE.test(text) ? addDaysKey(today, -2) : period === 'yesterday' ? addDaysKey(today, -1) : null,
    payment_method: /\b(upi|gpay|phonepe|paytm|online)\b|यूपीआई|ಯುಪಿಐ/u.test(text) ? 'upi' : /\b(cash|nakad|rokh)\b|नकद|रोख|ನಗದು/u.test(text) ? 'cash' : null,
    customer_name: null, expense_category: null, description: null, period: null, target_type: null, adjustment_reason: null,
  };
  const done = (intent, confidence, extra = {}) => ({ intent, confidence, language: 'unknown', entities: { ...base, ...extra } });
  const target = hit('sell') ? 'sale' : category || hit('expense') ? 'expense' : hit('buy') || /\bpurchase|kharid/.test(text) ? 'purchase' : 'any';

  if (hit('last') && hit('wrong') && numbers.length) {
    const c = correctedValue(raw);
    const money = c.money || target === 'expense';
    return done('TRANSACTION_CORRECTION', 0.85, { target_type: target, quantity: money ? null : c.value, unit: money ? null : c.unit, total_amount: money ? c.value : null, unit_price: null });
  }
  if (hit('cancel') && (hit('last') || hit('entry'))) return done('TRANSACTION_REVERSAL', 0.85, { target_type: target });
  if (hit('create')) return done('PRODUCT_CREATE', 0.8);

  const recording = v.total != null || v.unitPrice != null || v.quantities.length > 0;
  if (hit('low') && !recording) return done('LOW_STOCK_QUERY', 0.85);
  if (hit('question') && !recording) {
    const q = { period: period ?? 'today' };
    if (hit('profit')) return done('PROFIT_QUERY', 0.9, q);
    if (hit('expense')) return done('EXPENSE_QUERY', 0.9, { ...q, expense_category: category });
    if (hit('best')) return done('PRODUCT_PERFORMANCE_QUERY', 0.85, { period: period ?? 'week' });
    if (hit('sales')) return done('SALES_QUERY', 0.9, q);
    if (hit('summary')) return done('DAILY_SUMMARY', 0.85, q);
    if (product || hit('stock')) return done('INVENTORY_QUERY', product ? 0.9 : 0.6);
    return done('GENERAL_QUERY', 0.4);
  }
  if (!numbers.length && hit('profit')) return done('PROFIT_QUERY', 0.7, { period: period ?? 'today' });
  if (!numbers.length && hit('summary')) return done('DAILY_SUMMARY', 0.8, { period: period ?? 'today' });

  const credit = has(text, STEMS.credit), paid = has(text, STEMS.payment_received);
  const anyMoney = v.total ?? v.bare[0] ?? null;
  if (paid && !hit('buy') && !hit('sell') && !product) return done('PAYMENT_RECEIVED', 0.8, { total_amount: anyMoney, customer_name: extractCustomerName(raw, customers, 'payment_received') || null });
  if (product || v.quantities.length) {
    if (hit('expired')) return done('STOCK_ADJUSTMENT', 0.85, { adjustment_reason: 'expired' });
    if (hit('damaged')) return done('STOCK_ADJUSTMENT', 0.85, { adjustment_reason: 'damaged' });
    if (hit('opening')) return done('STOCK_ADJUSTMENT', 0.8, { adjustment_reason: 'opening' });
    if (hit('count') && product) return done('STOCK_ADJUSTMENT', 0.8, { adjustment_reason: 'count' });
  }

  if (hit('sell') || credit) {
    return done('SALE', product ? 0.9 : 0.7, {
      customer_name: credit ? extractCustomerName(raw, customers, 'credit') || null : null, payment_method: credit ? 'credit' : base.payment_method,
      total_amount: v.total ?? (v.quantities.length || v.unitPrice != null ? null : v.bare[0] ?? null), description: !product && hit('generic') ? 'General sale' : null,
    });
  }
  if (category && !v.quantities.some((q) => q.unit) && !(hit('buy') && product)) {
    return done('EXPENSE', 0.9, { expense_category: category, total_amount: anyMoney ?? v.unitPrice ?? v.quantities[0]?.n ?? null, quantity: null, unit: null, unit_price: null, product_name: null });
  }
  if (hit('buy') && (product || v.quantities.length)) return done('PURCHASE', product ? 0.9 : 0.7);
  if (hit('expense') || (hit('buy') && !product && anyMoney)) return done('EXPENSE', 0.6, { expense_category: 'Other', total_amount: anyMoney, product_name: null, description: raw.slice(0, 120) });
  if (product && !numbers.length) return done('INVENTORY_QUERY', 0.5);
  return done('UNKNOWN', 0.2);
}
