/**
 * Rule-based multilingual transaction parser (no network, no API key, not an LLM).
 * Handles native digits, number words, keyword stems for 10 Indian languages and romanized Hinglish.
 * When information is ambiguous it returns `questions` instead of guessing; the UI must resolve them
 * before anything can be saved.
 */

const DIGIT_SETS = ['०१२३४५६७८९', '০১২৩৪৫৬৭৮৯', '૦૧૨૩૪૫૬૭૮૯', '੦੧੨੩੪੫੬੭੮੯', '௦௧௨௩௪௫௬௭௮௯', '౦౧౨౩౪౫౬౭౮౯', '೦೧೨೩೪೫೬೭೮೯', '൦൧൨൩൪൫൬൭൮൯'];

export function normalizeDigits(text) {
  let out = '';
  for (const ch of text) {
    let mapped = ch;
    for (const set of DIGIT_SETS) {
      const i = set.indexOf(ch);
      if (i >= 0) { mapped = String(i); break; }
    }
    out += mapped;
  }
  return out;
}

/* ------------------------------ amounts ------------------------------ */

const MULTIPLIERS = [
  [/^(lakh|lac|lakhs|लाख|লাখ|லட்சம்|లక్ష|ಲಕ್ಷ|ലക്ഷം|લાખ|ਲੱਖ)$/u, 100000],
  [/^(thousand|hazar|hazaar|k|हजार|हज़ार|হাজার|ஆயிரம்|వేల|వేలు|ಸಾವಿರ|ആയിരം|હજાર|ਹਜ਼ਾਰ)$/u, 1000],
  [/^(hundred|sau|सौ|शंभर|शे|শ|শো|நூறு|వంద|ನೂರು|നൂറ്|સો|ਸੌ)$/u, 100],
];
const wordMultiplier = (w) => MULTIPLIERS.find(([re]) => re.test(w))?.[1] ?? null;

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, पंद्रह: 15, बीस: 20, पच्चीस: 25, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90, डेढ़: 1.5, डेढ: 1.5, ढाई: 2.5,
  दोन: 2, पाच: 5, सहा: 6, नऊ: 9, दहा: 10, वीस: 20, पंचवीस: 25, चाळीस: 40, पन्नास: 50, ऐंशी: 80, नव्वद: 90,
};

export const CURRENCY = ['rupee', 'rupaye', 'rupay', 'rupiye', 'rs', 'inr', '₹', 'रुपय', 'रुपए', 'रूपय', 'रु', 'টাকা', 'ரூபாய்', 'ரூபா', 'రూపాయ', 'రూ', 'ರೂಪಾಯಿ', 'ರೂ', 'രൂപ', 'રૂપિયા', 'રૂ', 'ਰੁਪਏ', 'ਰੁਪਿਆ'];
const UNITS = new Set(['kg', 'kgs', 'kilo', 'kilos', 'gram', 'grams', 'gm', 'litre', 'liter', 'litres', 'liters', 'ltr', 'packet', 'packets', 'pcs', 'piece', 'pieces', 'dozen', 'bag', 'bags', 'किलो', 'किग्रा', 'ग्राम', 'लीटर', 'पैकेट', 'दर्जन', 'पीस', 'बोरी', 'नग', 'কেজি', 'কিলো', 'கிலோ', 'కిలో', 'ಕಿಲೋ', 'കിലോ', 'કિલો', 'ਕਿਲੋ', 'baje', 'बजे', 'वाजता', 'am', 'pm']);
const MONTHS = new Set(['jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june', 'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november', 'dec', 'december']);

const splitTokens = (s) => s.split(/[\s।,.;:!?]+/).filter(Boolean);

function wordNumber(tokens) {
  const isNum = (t) => NUMBER_WORDS[t] != null || wordMultiplier(t) != null;
  for (let i = 0; i < tokens.length; i++) {
    if (!isNum(tokens[i]) || tokens[i] === 'k') continue;
    let total = 0, cur = 0, usedMult = false, j = i;
    while (j < tokens.length && (isNum(tokens[j]) || (tokens[j] === 'and' && j + 1 < tokens.length && isNum(tokens[j + 1])))) {
      const t = tokens[j];
      if (NUMBER_WORDS[t] != null) cur += NUMBER_WORDS[t];
      else if (wordMultiplier(t)) {
        const m = wordMultiplier(t);
        usedMult = true;
        if (m === 100) cur = (cur || 1) * 100;
        else { total += (cur || 1) * m; cur = 0; }
      }
      j++;
    }
    const v = total + cur;
    if (v > 0 && (usedMult || v >= 2)) return v;
    i = j;
  }
  return null;
}

/** Returns { amount, candidates } — amount is null when none or more than one plausible amount was spoken. */
export function extractAmounts(rawText) {
  const text = normalizeDigits(rawText).toLowerCase().replace(/(?<=\d),(?=\d{2,3}(?!\d))/g, '');
  const found = [];
  const re = /(\d+(?:\.\d+)?)/g;
  let m;
  while ((m = re.exec(text))) {
    let value = parseFloat(m[1]);
    const before = text.slice(0, m.index).trimEnd();
    let rest = text.slice(m.index + m[1].length);
    let next = splitTokens(rest.replace(/^\s*₹/, ''))[0] || '';
    const mult = next === 'k' || wordMultiplier(next) ? wordMultiplier(next) : null;
    if (mult) {
      value *= mult;
      rest = rest.trimStart().slice(next.length);
      next = splitTokens(rest)[0] || '';
    }
    if (!mult && (UNITS.has(next) || MONTHS.has(next))) continue; // "2 kg", "12 november", "5 baje"
    const currency = /(₹|\brs\.?|\binr)$/.test(before) || CURRENCY.some((c) => next.startsWith(c));
    if (Number.isFinite(value) && value > 0) found.push({ value: Math.round(value * 100) / 100, currency });
  }
  let pool = found.some((f) => f.currency) ? found.filter((f) => f.currency) : found;
  let candidates = [...new Set(pool.map((f) => f.value))];
  if (!candidates.length) {
    const w = wordNumber(splitTokens(text));
    if (w) candidates = [w];
  }
  return { amount: candidates.length === 1 ? candidates[0] : null, candidates };
}
export const extractAmount = (t) => extractAmounts(t).amount;

/* ------------------------------ keywords ------------------------------ */

export const STEMS = {
  payment_received: [
    'received', 'got back', 'paid back', 'paid me', 'repaid', 'returned', 'payment from', 'payment received', 'cleared', 'deposited', 'wapas', 'jama', 'chukaye', 'chukaya', 'mile', 'mila', 'mili', 'vasul',
    'जमा', 'वसूल', 'चुकाए', 'चुकाया', 'चुकवले', 'परत केले', 'परत दिले', 'वापस दिए', 'पैसे मिले', 'रुपये मिले', 'मिळाले',
    'পরিশোধ', 'ফেরত', 'திருப்பி', 'చెల్లించ', 'ಮರುಪಾವತಿ', 'തിരിച്ച', 'ચૂકવ્યા', 'ਮੋੜ', 'ਚੁਕਾ',
  ],
  credit: [
    'credit', 'udhaar', 'udhar', 'udhari', 'on account', 'owes', 'baaki', 'bakaya', 'borrowed',
    'उधार', 'उधारी', 'बाकी', 'বাকি', 'ধার', 'கடன்', 'అప్పు', 'ಸಾಲ', 'കടം', 'ઉધાર', 'ઉધારી', 'ਉਧਾਰ',
  ],
  expense: [
    'bought', 'buy', 'purchase', 'spent', 'expense', 'paid for', 'paid rent', 'rent', 'electricity', 'salary', 'wages', 'bill', 'kharid', 'khareed', 'kharcha', 'kharch', 'kharedi',
    'खरीद', 'खर्च', 'खरेदी', 'विकत घे', 'भाड़ा', 'भाडे', 'बिजली', 'वीज', 'पगार',
    'খরচ', 'কিনে', 'কিনেছি', 'செலவு', 'வாங்கி', 'ఖర్చు', 'కొన్న', 'ಖರ್ಚು', 'ಖರೀದಿ', 'ചെലവ്', 'വാങ്ങി', 'ખર્ચ', 'ખરીદ', 'ਖਰਚ', 'ਖਰੀਦ',
  ],
  sale: [
    'sold', 'sale', 'sell', 'becha', 'bech', 'bikri', 'bika', 'vikri', 'vikle', 'vikla',
    'बेच', 'बिक्री', 'बिका', 'विक्री', 'विकले', 'विकला', 'विकली',
    'বিক্রি', 'விற்', 'అమ్మ', 'ಮಾರಾಟ', 'വിറ്റ', 'വിൽ', 'વેચ', 'ਵੇਚ', 'ਵਿਕ',
  ],
  give: ['gave', 'given', 'give', 'diya', 'dia', 'दिया', 'दिले', 'दिलं', 'दिल्या', 'दिधा'],
};

const reCache = new Map();
function stemHit(text, stem) {
  if (/^[a-z ]+$/.test(stem)) {
    if (!reCache.has(stem)) reCache.set(stem, new RegExp('\\b' + stem));
    return reCache.get(stem).test(text);
  }
  return text.includes(stem);
}
export const has = (text, list) => list.some((s) => stemHit(text, s));

/* ------------------------------ dates ------------------------------ */

const YESTERDAY_CLEAR = ['yesterday', 'गतकाल', 'গতকাল', 'நேற்று', 'నిన్న', 'ನಿನ್ನೆ', 'ഇന്നലെ', 'ગઈકાલે'];
const DAY_BEFORE = ['day before yesterday', 'परसों', 'परवा'];
const KAL_AMBIGUOUS = ['कल', 'काल', 'ਕੱਲ੍ਹ', 'kal'];

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/* ------------------------------ customer ------------------------------ */

const NAME_STOP = new Set(['मैंने', 'हमने', 'उसने', 'आज', 'मी', 'मला', 'मैं', 'आपने', 'तुमने', 'दुकान', 'सामान']);
const CASE_MARKERS = ['कडून', 'कडे', 'ला', 'ने', 'को', 'से'];
const LATIN_STOP = /^(I|Today|Yesterday|Received|Gave|Sold|Bought|Paid|The|He|She|They|We)$/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function extractCustomerName(text, knownCustomers, type) {
  for (const c of knownCustomers || []) {
    if (!c) continue;
    const hit = /^[\x00-\x7f]+$/.test(c) ? new RegExp(`\\b${escapeRe(c)}\\b`, 'i').test(text) : text.includes(c);
    if (hit) return c;
  }
  let m = text.match(/\b(?:to|from|for|by)\s+([A-Z][a-z]{1,}(?:\s[A-Z][a-z]{1,})?)/);
  if (m && !LATIN_STOP.test(m[1])) return m[1];
  m = text.match(/\b([A-Z][a-z]{1,}(?:\s[A-Z][a-z]{1,})?)\s+(?:paid|took|owes|returned|gave|bought|ko|ne|se|kadun)\b/);
  if (m && !LATIN_STOP.test(m[1])) return m[1];
  if (type && type !== 'credit' && type !== 'payment_received') return '';
  const all = normalizeDigits(text).split(/[\s।,.!?]+/).filter(Boolean);
  const cut = all.findIndex((t) => /\d/.test(t) || t.startsWith('रुपय'));
  const tokens = cut > 0 ? all.slice(0, cut) : all;
  const isIndic = (t) => /[\u0900-\u0DFF]/.test(t);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (NAME_STOP.has(t) || !isIndic(t) || CASE_MARKERS.includes(t)) continue;
    if (i + 1 < tokens.length && CASE_MARKERS.includes(tokens[i + 1])) return t;
    for (const mk of CASE_MARKERS) {
      if (t.endsWith(mk) && t.length - mk.length >= 2) {
        const stem = t.slice(0, -mk.length);
        if (!NAME_STOP.has(stem)) return stem;
      }
    }
  }
  return '';
}

function extractDescription(text) {
  const en = text.match(/\b(?:sold|bought|purchased|sale of|spent on|paid for|gave)\s+(.+?)\s+(?:worth|for|of|at|to)\s+(?:rs\.?|rupees|₹)?\s*[\d,]*/i);
  if (en && en[1] && !/^\d/.test(en[1])) return en[1].trim();
  return text.trim().replace(/\s+/g, ' ').slice(0, 200);
}

/* ------------------------------ main ------------------------------ */

export const ALL_TYPES = ['sale', 'expense', 'credit', 'payment_received'];

/**
 * @returns draft { type|null, amount|null, amountCandidates, description, customerName, paymentStatus, date|null,
 *   confidence, warnings:[codes], questions:[{field, code, options?}] }
 */
export function parseTransaction(transcript, opts = {}) {
  const today = opts.today ? new Date(opts.today) : new Date();
  const original = String(transcript || '').trim();
  const text = normalizeDigits(original).toLowerCase();
  const questions = [];

  const { amount, candidates } = extractAmounts(original);

  const f = {
    payment_received: has(text, STEMS.payment_received),
    credit: has(text, STEMS.credit),
    expense: has(text, STEMS.expense),
    sale: has(text, STEMS.sale),
  };
  const gave = has(text, STEMS.give);
  const active = ALL_TYPES.filter((t) => f[t]);

  const known = opts.knownCustomers || [];
  let customerGuess = extractCustomerName(original, known, 'credit');
  let type = null;
  let typeOptions = null;
  let typeCode = 'TYPE_UNKNOWN';

  if (active.length === 0) {
    if (/\b\w+\s+paid\b/i.test(original) && customerGuess) type = 'payment_received';
    else if (/\bpaid\b/i.test(original)) { typeOptions = ['expense', 'payment_received']; typeCode = 'TYPE_AMBIGUOUS'; }
    else if (gave && customerGuess) { typeOptions = ['sale', 'credit']; typeCode = 'TYPE_AMBIGUOUS'; }
  } else if (active.length === 1) type = active[0];
  else if (f.payment_received && f.credit && !f.sale && !f.expense) type = 'payment_received';
  else if (f.credit && f.sale && !f.expense && !f.payment_received) type = 'credit';
  else { typeOptions = active; typeCode = 'TYPE_AMBIGUOUS'; }

  if (!type) questions.push({ field: 'type', code: typeCode, options: typeOptions || ALL_TYPES });

  const customerName = extractCustomerName(original, known, type ?? 'credit');
  if (amount == null) {
    questions.push(candidates.length > 1 ? { field: 'amount', code: 'AMOUNT_MULTIPLE', options: candidates } : { field: 'amount', code: 'AMOUNT_MISSING' });
  }
  if ((type === 'credit' || type === 'payment_received') && !customerName) questions.push({ field: 'customer', code: 'CUSTOMER_MISSING' });

  let date = new Date(today);
  if (DAY_BEFORE.some((w) => text.includes(w))) date = addDays(today, -2);
  else if (YESTERDAY_CLEAR.some((w) => text.includes(w))) date = addDays(today, -1);
  else if (KAL_AMBIGUOUS.some((w) => (/^[a-z]+$/.test(w) ? new RegExp(`\\b${w}\\b`).test(text) : text.includes(w)))) {
    date = null;
    questions.push({ field: 'date', code: 'DATE_AMBIGUOUS', options: [addDays(today, -1).toISOString(), today.toISOString()] });
  }

  const blocking = questions.some((q) => q.field === 'type' || q.field === 'amount');
  return {
    type,
    amount,
    amountCandidates: candidates,
    description: extractDescription(original),
    customerName,
    paymentStatus: type === 'credit' ? 'unpaid' : 'paid',
    date: date ? date.toISOString() : null,
    confidence: !questions.length ? 'high' : blocking ? 'low' : 'medium',
    warnings: questions.map((q) => q.code),
    questions,
  };
}
