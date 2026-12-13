import { displayName } from '../domain/catalogue.js';

/**
 * Reply templates: [English, Hindi, Marathi, Kannada]. Every figure comes from the ledger; templates only place it.
 * Tone: how people talk across a shop counter, for an owner who may not read. Short sentences, no accounting words,
 * every question answerable by voice. Hindi, Marathi and Kannada are machine-written: have native speakers check them.
 */
const LANGS = ['en', 'hi', 'mr', 'kn'];
export const hasTemplates = (lang) => LANGS.includes(lang);

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
const mf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const money = (n) => `${n < 0 ? '-' : ''}₹${mf.format(Math.abs(n))}`;

const UNIT = {
  kg: ['kg', 'किलो', 'किलो', 'ಕೆಜಿ'], gram: ['g', 'ग्राम', 'ग्रॅम', 'ಗ್ರಾಂ'], litre: ['litre', 'लीटर', 'लिटर', 'ಲೀಟರ್'], ml: ['ml', 'मिली', 'मिली', 'ಮಿಲಿ'],
  packet: ['packets', 'पैकेट', 'पॅकेट', 'ಪ್ಯಾಕೆಟ್'], piece: ['pieces', 'पीस', 'नग', 'ಪೀಸ್'], box: ['boxes', 'डिब्बे', 'बॉक्स', 'ಬಾಕ್ಸ್'], dozen: ['dozen', 'दर्जन', 'डझन', 'ಡಜನ್'], bundle: ['bundles', 'बंडल', 'जुडी', 'ಕಟ್ಟು'],
};
const CATEGORY = {
  Rent: ['Rent', 'दुकान का किराया', 'दुकानाचं भाडं', 'ಅಂಗಡಿ ಬಾಡಿಗೆ'], Electricity: ['Electricity', 'बिजली का बिल', 'लाईट बिल', 'ಕರೆಂಟ್ ಬಿಲ್'], Salary: ['Salary', 'पगार', 'पगार', 'ಸಂಬಳ'], Transportation: ['Transport', 'गाड़ी-भाड़ा', 'गाडी-भाडं', 'ಗಾಡಿ ಬಾಡಿಗೆ'],
  Maintenance: ['Repairs', 'मरम्मत', 'दुरुस्ती', 'ರಿಪೇರಿ'], Packaging: ['Bags and packing', 'थैली और पैकिंग', 'पिशव्या आणि पॅकिंग', 'ಚೀಲ ಮತ್ತು ಪ್ಯಾಕಿಂಗ್'], 'Phone/internet': ['Phone recharge', 'मोबाइल रिचार्ज', 'मोबाईल रिचार्ज', 'ಮೊಬೈಲ್ ರೀಚಾರ್ಜ್'], Other: ['Other', 'दूसरा खर्च', 'इतर खर्च', 'ಬೇರೆ ಖರ್ಚು'],
};
const PERIOD = {
  today: ['Today', 'आज', 'आज', 'ಇವತ್ತು'], yesterday: ['Yesterday', 'कल', 'काल', 'ನಿನ್ನೆ'], week: ['This week', 'इस हफ्ते', 'या आठवड्यात', 'ಈ ವಾರ'], month: ['This month', 'इस महीने', 'या महिन्यात', 'ಈ ತಿಂಗಳು'],
};
// Hindi and Marathi names are all feminine, so "पिछली" and "मागची" always fit.
const KIND = {
  purchase: ['purchase', 'खरीद', 'खरेदी', 'ಖರೀದಿ'], sale: ['sale', 'बिक्री', 'विक्री', 'ಮಾರಾಟ'], credit: ['credit sale', 'उधारी', 'उधारी', 'ಸಾಲ'], expense: ['expense', 'खर्चे की एंट्री', 'खर्चाची नोंद', 'ಖರ್ಚು'],
  payment_received: ['payment', 'वसूली', 'वसुली', 'ವಸೂಲಿ'], adjustment: ['stock count', 'माल की गिनती', 'मालाची मोजणी', 'ಸಾಮಾನಿನ ಲೆಕ್ಕ'], damaged: ['damaged goods entry', 'खराब माल की एंट्री', 'खराब मालाची नोंद', 'ಹಾಳಾದ ಸಾಮಾನು'], expired: ['expired goods entry', 'पुराने माल की एंट्री', 'जुन्या मालाची नोंद', 'ಹಳೆ ಸಾಮಾನು'],
  opening_stock: ['first stock', 'पहले के माल की एंट्री', 'आधीच्या मालाची नोंद', 'ಮೊದಲಿನ ಸಾಮಾನು'], any: ['entry', 'एंट्री', 'नोंद', 'ಲೆಕ್ಕ'],
};
const ABOUT = ['about', 'करीब', 'जवळपास', 'ಸುಮಾರು'];

/** Formatting helpers bound to one language. */
export function fmt(lang) {
  const i = Math.max(0, LANGS.indexOf(lang));
  const pick = (table, key) => table[key]?.[i] ?? key ?? '';
  return {
    i, money, n: (x) => nf.format(x), qty: (x, unit) => `${nf.format(x)} ${pick(UNIT, unit)}`, unit: (u) => pick(UNIT, u), name: (p) => displayName(p, LANGS[i]),
    category: (c) => pick(CATEGORY, c), period: (p) => pick(PERIOD, p), kind: (k) => pick(KIND, k),
    /** For answers only: nobody says paise aloud. "About" is added whenever something was rounded; entries stay exact. */
    about: (x) => { const a = Math.abs(x), whole = Math.round(a); return whole === 0 || Math.abs(a - whole) < 0.005 ? money(a) : `${ABOUT[i]} ${money(whole)}`; },
  };
}

const RUPEES = ['rupees', 'रुपये', 'रुपये', 'ರೂಪಾಯಿ'];
/** The same reply written for a voice: "₹1,220 ला" becomes "1220 रुपयांना". */
export function forSpeech(text, lang) {
  const i = LANGS.indexOf(lang);
  if (i < 0) return text;
  return text
    .replace(/(\d),(?=\d)/g, '$1').replace(/(-?)₹(\d+(?:\.\d+)?)/g, (_, sign, n) => `${sign}${n} ${RUPEES[i]}`)
    .replace(/रुपये (ला|ची|चा)(?=[\s,.?]|$)/g, (_, x) => `रुपयां${x === 'ला' ? 'ना' : x}`).replace(/ರೂಪಾಯಿ ಗೆ(?=[\s,.?]|$)/g, 'ರೂಪಾಯಿಗೆ').replace(/([^\s:]) ["“]/g, '$1, ').replace(/["“”]/g, '');
}

const q = (d, f) => `${f.qty(d.quantity, d.unit)} ${f.name(d.product)}`;
const left = (d, f) => `${f.qty(d.stock, d.product.baseUnit)} ${f.name(d.product)}`;
const have = (p, f) => f.qty(p.stock?.qty ?? 0, p.baseUnit);
const names = (d) => d.names.join(', ');

/** Money made on goods, then spending, then what is left or lost. No words for "gross" or "net". */
const earned = [
  (d, f) => (d.t.grossProfit < 0 ? `you lost ${f.about(d.t.grossProfit)} on goods.` : `you made ${f.about(d.t.grossProfit)} on goods.`),
  (d, f) => (d.t.grossProfit < 0 ? `माल पर ${f.about(d.t.grossProfit)} का नुकसान हुआ।` : `माल पर ${f.about(d.t.grossProfit)} की कमाई हुई।`),
  (d, f) => (d.t.grossProfit < 0 ? `मालावर ${f.about(d.t.grossProfit)} चा तोटा झाला.` : `मालावर ${f.about(d.t.grossProfit)} ची कमाई झाली.`),
  (d, f) => (d.t.grossProfit < 0 ? `ಸಾಮಾನಿನಲ್ಲಿ ${f.about(d.t.grossProfit)} ನಷ್ಟ ಆಯ್ತು.` : `ಸಾಮಾನಿನಲ್ಲಿ ${f.about(d.t.grossProfit)} ಲಾಭ ಬಂತು.`),
];
const after = [
  (d, f) => ` You spent ${f.about(d.t.expenses)}. ${d.t.netProfit < 0 ? `So you are ${f.about(d.t.netProfit)} in loss.` : `After that, ${f.about(d.t.netProfit)} is left.`}`,
  (d, f) => ` ${f.about(d.t.expenses)} खर्च हुए। ${d.t.netProfit < 0 ? `यानी ${f.about(d.t.netProfit)} का घाटा है।` : `खर्च काटकर ${f.about(d.t.netProfit)} बचे।`}`,
  (d, f) => ` ${f.about(d.t.expenses)} खर्च झाले. ${d.t.netProfit < 0 ? `म्हणजे ${f.about(d.t.netProfit)} चा तोटा आहे.` : `खर्च जाऊन ${f.about(d.t.netProfit)} उरले.`}`,
  (d, f) => ` ${f.about(d.t.expenses)} ಖರ್ಚಾಯ್ತು. ${d.t.netProfit < 0 ? `ಅಂದ್ರೆ ${f.about(d.t.netProfit)} ನಷ್ಟ.` : `ಖರ್ಚು ಕಳೆದು ${f.about(d.t.netProfit)} ಉಳೀತು.`}`,
];
const result = (d, f) => earned[f.i](d, f) + (d.t.expenses ? after[f.i](d, f) : '');
const quiet = (d) => !d.t.revenue && !d.t.expenses;
const four = (fn) => [fn, fn, fn, fn];
const lowItem = [
  (p, f) => (p.stock.qty > 0 ? `${f.name(p)}, ${have(p, f)} left` : `${f.name(p)}, finished`),
  (p, f) => (p.stock.qty > 0 ? `${f.name(p)} सिर्फ ${have(p, f)}` : `${f.name(p)} खत्म`),
  (p, f) => (p.stock.qty > 0 ? `${f.name(p)} फक्त ${have(p, f)}` : `${f.name(p)} संपलं`),
  (p, f) => (p.stock.qty > 0 ? `${f.name(p)} ${have(p, f)} ಮಾತ್ರ` : `${f.name(p)} ಖಾಲಿ`),
];
const lowList = (d, f) => d.items.map((p) => lowItem[f.i](p, f)).join('; ');

// d = data, f = formatting helpers
const T = {
  ASK_PRODUCT: [() => 'Which item?', () => 'कौन सा माल?', () => 'कोणता माल?', () => 'ಯಾವ ಸಾಮಾನು?'],
  NOT_FOUND: [(d) => `I can't find "${d.spoken}" in your shop. Say the item name again.`, (d) => `"${d.spoken}" आपकी दुकान में नहीं दिख रहा। माल का नाम फिर से बोलिए।`, (d) => `"${d.spoken}" तुमच्या दुकानात दिसत नाही. मालाचं नाव परत सांगा.`, (d) => `"${d.spoken}" ನಿಮ್ಮ ಅಂಗಡಿಯಲ್ಲಿ ಕಾಣ್ತಿಲ್ಲ. ಸಾಮಾನಿನ ಹೆಸರು ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ.`],
  CHOOSE_PRODUCT: [(d) => `Which one: ${names(d)}?`, (d) => `कौन सा वाला: ${names(d)}?`, (d) => `यातलं कोणतं: ${names(d)}?`, (d) => `ಇದರಲ್ಲಿ ಯಾವುದು: ${names(d)}?`],
  ASK_QUANTITY: [(d, f) => `How much ${f.name(d.product)}?`, (d, f) => `${f.name(d.product)} कितना?`, (d, f) => `${f.name(d.product)} किती?`, (d, f) => `${f.name(d.product)} ಎಷ್ಟು?`],
  ASK_UNIT: [(d, f) => `${f.name(d.product)} is new here. Do you sell it by kg, litre, packet or piece?`, (d, f) => `${f.name(d.product)} नया माल है। किलो से बेचते हैं, लीटर से, पैकेट से या पीस से?`, (d, f) => `${f.name(d.product)} नवीन माल आहे. किलोवर विकता, लिटरवर, पॅकेटवर की नगावर?`, (d, f) => `${f.name(d.product)} ಹೊಸ ಸಾಮಾನು. ಕೆಜಿ, ಲೀಟರ್, ಪ್ಯಾಕೆಟ್, ಪೀಸ್, ಯಾವುದರಲ್ಲಿ ಮಾರ್ತೀರಿ?`],
  UNIT_MISMATCH: [(d, f) => `We count ${f.name(d.product)} in ${f.unit(d.product.baseUnit)}. How many ${f.unit(d.product.baseUnit)}?`, (d, f) => `${f.name(d.product)} का हिसाब ${f.unit(d.product.baseUnit)} में है। कितने ${f.unit(d.product.baseUnit)}?`, (d, f) => `${f.name(d.product)} चा हिशोब ${f.unit(d.product.baseUnit)} मध्ये आहे. किती ${f.unit(d.product.baseUnit)}?`, (d, f) => `${f.name(d.product)} ಲೆಕ್ಕ ${f.unit(d.product.baseUnit)} ನಲ್ಲಿದೆ. ಎಷ್ಟು ${f.unit(d.product.baseUnit)}?`],
  ASK_COST: [(d, f) => `${q(d, f)}. How much did you pay?`, (d, f) => `${q(d, f)}। कितने पैसे दिए?`, (d, f) => `${q(d, f)}. किती पैसे दिले?`, (d, f) => `${q(d, f)}. ಎಷ್ಟು ದುಡ್ಡು ಕೊಟ್ರಿ?`],
  ASK_PRICE: [(d, f) => `${q(d, f)}. How much did you sell it for?`, (d, f) => `${q(d, f)}। कितने में बेचा?`, (d, f) => `${q(d, f)}. कितीला विकलं?`, (d, f) => `${q(d, f)}. ಎಷ್ಟಕ್ಕೆ ಮಾರಿದ್ರಿ?`],
  PRICE_CONFLICT: [(d, f) => `${f.n(d.quantity)} at ${f.money(d.unitPrice)} each comes to ${f.money(d.expected)}. How much was it in all?`, (d, f) => `एक का ${f.money(d.unitPrice)}, तो ${f.n(d.quantity)} का ${f.money(d.expected)} बनता है। कुल कितने पैसे हुए?`, (d, f) => `एकाचे ${f.money(d.unitPrice)}, तर ${f.n(d.quantity)} चे ${f.money(d.expected)} होतात. एकूण किती पैसे झाले?`, (d, f) => `ಒಂದಕ್ಕೆ ${f.money(d.unitPrice)} ಅಂದ್ರೆ ${f.n(d.quantity)} ಕ್ಕೆ ${f.money(d.expected)} ಆಗುತ್ತೆ. ಒಟ್ಟು ಎಷ್ಟಾಯ್ತು?`],
  ASK_AMOUNT: [() => 'How many rupees?', () => 'कितने रुपये?', () => 'किती रुपये?', () => 'ಎಷ್ಟು ರೂಪಾಯಿ?'],
  ASK_CUSTOMER: [() => "What is the customer's name?", () => 'ग्राहक का नाम क्या है?', () => 'गिऱ्हाईकाचं नाव काय?', () => 'ಗಿರಾಕಿ ಹೆಸರೇನು?'],
  CONFIRM_PURCHASE: [(d, f) => `${q(d, f)} came in, for ${f.money(d.totalAmount)}. Shall I write it down?`, (d, f) => `${q(d, f)} आया, ${f.money(d.totalAmount)} का। लिख दूँ?`, (d, f) => `${q(d, f)} घेतलं, ${f.money(d.totalAmount)} ला. लिहून ठेवू?`, (d, f) => `${q(d, f)} ಬಂತು, ${f.money(d.totalAmount)} ಗೆ. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_PURCHASE_UNKNOWN: [(d, f) => `${q(d, f)} came in, price not known. Without the price I can't tell your profit on it. Shall I write it down?`, (d, f) => `${q(d, f)} आया, दाम पता नहीं। दाम के बिना इसकी कमाई नहीं निकलेगी। लिख दूँ?`, (d, f) => `${q(d, f)} आलं, भाव माहीत नाही. भावाशिवाय याची कमाई सांगता येणार नाही. लिहून ठेवू?`, (d, f) => `${q(d, f)} ಬಂತು, ರೇಟ್ ಗೊತ್ತಿಲ್ಲ. ರೇಟ್ ಇಲ್ಲದೆ ಇದರ ಲಾಭ ಗೊತ್ತಾಗಲ್ಲ. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_SALE: [(d, f) => `Sold ${q(d, f)} for ${f.money(d.totalAmount)}. Shall I write it down?`, (d, f) => `${q(d, f)} बेचा, ${f.money(d.totalAmount)} में। लिख दूँ?`, (d, f) => `${q(d, f)} विकलं, ${f.money(d.totalAmount)} ला. लिहून ठेवू?`, (d, f) => `${q(d, f)} ಮಾರಿದ್ರಿ, ${f.money(d.totalAmount)} ಗೆ. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_CREDIT: [(d, f) => `${d.customerName} took ${q(d, f)} on credit, ${f.money(d.totalAmount)}. Shall I write it down?`, (d, f) => `${d.customerName} के नाम उधार: ${q(d, f)}, ${f.money(d.totalAmount)}। लिख दूँ?`, (d, f) => `${d.customerName} च्या नावावर उधार: ${q(d, f)}, ${f.money(d.totalAmount)}. लिहून ठेवू?`, (d, f) => `${d.customerName} ಹೆಸರಲ್ಲಿ ಸಾಲ: ${q(d, f)}, ${f.money(d.totalAmount)}. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_GENERAL_SALE: [(d, f) => `Sale of ${f.money(d.totalAmount)}, no item name, so your stock stays the same. Shall I write it down?`, (d, f) => `${f.money(d.totalAmount)} की बिक्री, माल का नाम नहीं। माल की गिनती वही रहेगी। लिख दूँ?`, (d, f) => `${f.money(d.totalAmount)} ची विक्री, मालाचं नाव नाही. मालाची मोजणी तशीच राहील. लिहून ठेवू?`, (d, f) => `${f.money(d.totalAmount)} ವ್ಯಾಪಾರ, ಸಾಮಾನಿನ ಹೆಸರಿಲ್ಲ. ಸಾಮಾನಿನ ಲೆಕ್ಕ ಹಾಗೇ ಇರುತ್ತೆ. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_EXPENSE: [(d, f) => `${f.category(d.expenseCategory)}: spent ${f.money(d.totalAmount)}. Shall I write it down?`, (d, f) => `${f.category(d.expenseCategory)}, ${f.money(d.totalAmount)}। लिख दूँ?`, (d, f) => `${f.category(d.expenseCategory)}, ${f.money(d.totalAmount)}. लिहून ठेवू?`, (d, f) => `${f.category(d.expenseCategory)}, ${f.money(d.totalAmount)}. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_PAYMENT: [(d, f) => `${d.customerName} gave you ${f.money(d.totalAmount)}. Shall I write it down?`, (d, f) => `${d.customerName} ने ${f.money(d.totalAmount)} दिए। लिख दूँ?`, (d, f) => `${d.customerName} कडून ${f.money(d.totalAmount)} आले. लिहून ठेवू?`, (d, f) => `${d.customerName} ${f.money(d.totalAmount)} ಕೊಟ್ರು. ಬರೆದುಕೊಳ್ಳಲಾ?`],
  CONFIRM_REMOVE: [
    (d, f) => `${q(d, f)} ${d.kind === 'expired' ? 'got too old' : 'got spoiled'}. Shall I take it out of your stock?`, (d, f) => `${q(d, f)} ${d.kind === 'expired' ? 'की तारीख निकल गई' : 'खराब हो गया'}। माल में से घटा दूँ?`,
    (d, f) => `${q(d, f)} ${d.kind === 'expired' ? 'ची तारीख संपली' : 'खराब झालं'}. मालातून कमी करू?`, (d, f) => `${q(d, f)} ${d.kind === 'expired' ? 'ಡೇಟ್ ಮುಗೀತು' : 'ಹಾಳಾಯ್ತು'}. ಸಾಮಾನಿನಿಂದ ಕಮ್ಮಿ ಮಾಡಲಾ?`,
  ],
  CONFIRM_COUNT: [(d, f) => `The book says ${have(d.product, f)} of ${f.name(d.product)}. You counted ${f.qty(d.quantity, d.unit)}. Shall I change it?`, (d, f) => `${f.name(d.product)} खाते में ${have(d.product, f)} है, आपने ${f.qty(d.quantity, d.unit)} गिना। बदल दूँ?`, (d, f) => `${f.name(d.product)} वहीत ${have(d.product, f)} आहे, तुम्ही ${f.qty(d.quantity, d.unit)} मोजलं. बदलू?`, (d, f) => `${f.name(d.product)} ಲೆಕ್ಕದಲ್ಲಿ ${have(d.product, f)} ಇದೆ, ನೀವು ${f.qty(d.quantity, d.unit)} ಎಣಿಸಿದ್ರಿ. ಬದಲಾಯಿಸಲಾ?`],
  CONFIRM_CREATE: [(d, f) => `New item, ${f.name(d.product)}, sold by ${f.unit(d.product.baseUnit)}. Shall I add it?`, (d, f) => `नया माल, ${f.name(d.product)}, हिसाब ${f.unit(d.product.baseUnit)} में। जोड़ दूँ?`, (d, f) => `नवीन माल, ${f.name(d.product)}, हिशोब ${f.unit(d.product.baseUnit)} मध्ये. जोडू?`, (d, f) => `ಹೊಸ ಸಾಮಾನು, ${f.name(d.product)}, ಲೆಕ್ಕ ${f.unit(d.product.baseUnit)} ನಲ್ಲಿ. ಸೇರಿಸಲಾ?`],
  CONFIRM_CORRECTION: [(d, f) => `Last ${f.kind(d.kind)}, ${d.label}: it was ${d.before}, make it ${d.after}. Shall I change it?`, (d, f) => `पिछली ${f.kind(d.kind)}, ${d.label}: पहले ${d.before} लिखा था, अब ${d.after}। बदल दूँ?`, (d, f) => `मागची ${f.kind(d.kind)}, ${d.label}: आधी ${d.before} लिहिलं होतं, आता ${d.after}. बदलू?`, (d, f) => `ಹಿಂದಿನ ${f.kind(d.kind)}, ${d.label}: ಮೊದಲು ${d.before} ಇತ್ತು, ಈಗ ${d.after}. ಬದಲಾಯಿಸಲಾ?`],
  CONFIRM_REVERSAL: [(d, f) => `Last ${f.kind(d.kind)}, ${d.label}, ${d.before}. Shall I remove it?`, (d, f) => `पिछली ${f.kind(d.kind)}, ${d.label}, ${d.before}। हटा दूँ?`, (d, f) => `मागची ${f.kind(d.kind)}, ${d.label}, ${d.before}. काढून टाकू?`, (d, f) => `ಹಿಂದಿನ ${f.kind(d.kind)}, ${d.label}, ${d.before}. ತೆಗೆದುಹಾಕಲಾ?`],
  // Each way out is spoken, because the owner may not be able to read the buttons. Answers are matched in engine.js.
  SHORTAGE: [
    (d, f) => (d.available > 0 ? `The book shows only ${have(d.product, f)} of ${f.name(d.product)}.` : `The book shows no ${f.name(d.product)} left.`) + (d.sells ? `${d.available > 0 ? ' Shall I sell just that?' : ''} If you had more, say "had more".` : ' Say "no", then tell me again.'),
    (d, f) => (d.available > 0 ? `खाते में ${f.name(d.product)} सिर्फ ${have(d.product, f)} है।` : `खाते में ${f.name(d.product)} खत्म है।`) + (d.sells ? `${d.available > 0 ? ' उतना ही बेच दूँ?' : ''} दुकान में ज़्यादा था, तो बोलिए "ज़्यादा था"।` : ' "रहने दो" बोलिए, फिर से बताइए।'),
    (d, f) => (d.available > 0 ? `वहीत ${f.name(d.product)} फक्त ${have(d.product, f)} आहे.` : `वहीत ${f.name(d.product)} संपलेलं आहे.`) + (d.sells ? `${d.available > 0 ? ' तेवढंच विकू?' : ''} दुकानात जास्त होतं, तर "जास्त होतं" म्हणा.` : ' "राहू दे" म्हणा आणि परत सांगा.'),
    (d, f) => (d.available > 0 ? `ಲೆಕ್ಕದಲ್ಲಿ ${f.name(d.product)} ${have(d.product, f)} ಮಾತ್ರ ಇದೆ.` : `ಲೆಕ್ಕದಲ್ಲಿ ${f.name(d.product)} ಖಾಲಿ.`) + (d.sells ? `${d.available > 0 ? ' ಅಷ್ಟೇ ಮಾರಲಾ?' : ''} ಅಂಗಡಿಯಲ್ಲಿ ಜಾಸ್ತಿ ಇದ್ರೆ "ಜಾಸ್ತಿ ಇತ್ತು" ಅನ್ನಿ.` : ' "ಬೇಡ" ಅನ್ನಿ, ಮತ್ತೆ ಹೇಳಿ.'),
  ],
  SAVED_STOCK: [(d, f) => `Written down. You now have ${left(d, f)}.`, (d, f) => `लिख दिया। अब ${left(d, f)} है।`, (d, f) => `लिहून ठेवलं. आता ${left(d, f)} आहे.`, (d, f) => `ಬರೆದುಕೊಂಡೆ. ಈಗ ${left(d, f)} ಇದೆ.`],
  SAVED_SALE: [
    (d, f) => `Written down. ${d.profit < 0 ? 'You lost' : 'You made'} ${f.about(d.profit)} on this. ${left(d, f)} left.`, (d, f) => `लिख दिया। इसमें ${f.about(d.profit)} ${d.profit < 0 ? 'का नुकसान हुआ' : 'की कमाई हुई'}। अब ${left(d, f)} बाकी है।`,
    (d, f) => `लिहून ठेवलं. यात ${f.about(d.profit)} ${d.profit < 0 ? 'चा तोटा झाला' : 'ची कमाई झाली'}. आता ${left(d, f)} उरलं आहे.`, (d, f) => `ಬರೆದುಕೊಂಡೆ. ಇದರಲ್ಲಿ ${f.about(d.profit)} ${d.profit < 0 ? 'ನಷ್ಟ ಆಯ್ತು' : 'ಲಾಭ ಬಂತು'}. ಈಗ ${left(d, f)} ಉಳಿದಿದೆ.`,
  ],
  SAVED: [() => 'Written down.', () => 'लिख दिया।', () => 'लिहून ठेवलं.', () => 'ಬರೆದುಕೊಂಡೆ.'],
  REVERSED: [() => 'Done, I removed it.', () => 'ठीक है, हटा दिया।', () => 'बरं, काढून टाकलं.', () => 'ಸರಿ, ತೆಗೆದುಹಾಕಿದೆ.'],
  CANCELLED: [() => "Okay, I didn't write it.", () => 'ठीक है, नहीं लिखा।', () => 'बरं, लिहिलं नाही.', () => 'ಸರಿ, ಬರೆದುಕೊಂಡಿಲ್ಲ.'],
  DUPLICATE: [() => 'I wrote this same thing just now. Write it once more?', () => 'यही चीज़ अभी-अभी लिखी थी। एक बार और लिखूँ?', () => 'हेच आत्ताच लिहिलं होतं. अजून एकदा लिहू?', () => 'ಇದನ್ನೇ ಈಗಷ್ಟೇ ಬರೆದೆ. ಇನ್ನೊಂದು ಸಲ ಬರೆಯಲಾ?'],
  OVERPAYMENT: [(d, f) => `${d.customerName} has to give only ${f.money(d.owed)}. Still write it?`, (d, f) => `${d.customerName} पर तो सिर्फ ${f.money(d.owed)} उधार है। फिर भी लिख दूँ?`, (d, f) => `${d.customerName} कडे तर फक्त ${f.money(d.owed)} उधारी आहे. तरी लिहू?`, (d, f) => `${d.customerName} ಸಾಲ ${f.money(d.owed)} ಮಾತ್ರ ಇದೆ. ಆದ್ರೂ ಬರೆಯಲಾ?`],
  NOTHING_TO_CHANGE: [(d, f) => `I can't find any earlier ${f.kind(d.kind)}.`, (d, f) => `पहले की कोई ${f.kind(d.kind)} नहीं मिली।`, (d, f) => `आधीची कोणती ${f.kind(d.kind)} सापडली नाही.`, (d, f) => `ಹಿಂದಿನ ${f.kind(d.kind)} ಸಿಗಲಿಲ್ಲ.`],
  REFUSED: [(d) => d.message, () => 'ये नहीं बदल सकते, इसका कुछ माल बिक चुका है।', () => 'हे बदलता येणार नाही, यातला काही माल विकला गेला आहे.', () => 'ಇದನ್ನು ಬದಲಾಯಿಸೋಕೆ ಆಗಲ್ಲ, ಇದರಲ್ಲಿ ಸ್ವಲ್ಪ ಸಾಮಾನು ಮಾರಿ ಆಗಿದೆ.'],
  STOCK: [
    (d, f) => (d.product.stock.qty > 0 ? `${have(d.product, f)} of ${f.name(d.product)} left.${d.low ? " It's getting low, buy some more." : ''}` : `${f.name(d.product)} is finished. Buy some more.`),
    (d, f) => (d.product.stock.qty > 0 ? `${f.name(d.product)} ${have(d.product, f)} बाकी है।${d.low ? ' कम रह गया है, मँगवा लीजिए।' : ''}` : `${f.name(d.product)} खत्म हो गया। मँगवा लीजिए।`),
    (d, f) => (d.product.stock.qty > 0 ? `${f.name(d.product)} ${have(d.product, f)} उरलं आहे.${d.low ? ' कमी राहिलंय, मागवून घ्या.' : ''}` : `${f.name(d.product)} संपलं. मागवून घ्या.`),
    (d, f) => (d.product.stock.qty > 0 ? `${f.name(d.product)} ${have(d.product, f)} ಉಳಿದಿದೆ.${d.low ? ' ಕಮ್ಮಿ ಆಗಿದೆ, ತರಿಸಿಕೊಳ್ಳಿ.' : ''}` : `${f.name(d.product)} ಖಾಲಿ ಆಯ್ತು. ತರಿಸಿಕೊಳ್ಳಿ.`),
  ],
  STOCK_TOTAL: [
    (d, f) => `You have ${f.n(d.productCount)} kinds of goods, worth ${f.about(d.value)}.${d.lowCount ? ` ${f.n(d.lowCount)} of them are getting low.` : ''}`, (d, f) => `दुकान में ${f.n(d.productCount)} तरह का माल है, ${f.about(d.value)} का।${d.lowCount ? ` ${f.n(d.lowCount)} चीज़ें कम हैं।` : ''}`,
    (d, f) => `दुकानात ${f.n(d.productCount)} प्रकारचा माल आहे, ${f.about(d.value)} चा.${d.lowCount ? ` ${f.n(d.lowCount)} वस्तू कमी आहेत.` : ''}`, (d, f) => `ಅಂಗಡಿಯಲ್ಲಿ ${f.n(d.productCount)} ತರದ ಸಾಮಾನು ಇದೆ, ಬೆಲೆ ${f.about(d.value)}.${d.lowCount ? ` ${f.n(d.lowCount)} ಕಮ್ಮಿ ಇವೆ.` : ''}`,
  ],
  SALES: [(d, f) => `${f.period(d.period)} you sold goods for ${f.about(d.t.revenue)}.`, (d, f) => `${f.period(d.period)} ${f.about(d.t.revenue)} की बिक्री हुई।`, (d, f) => `${f.period(d.period)} ${f.about(d.t.revenue)} ची विक्री झाली.`, (d, f) => `${f.period(d.period)} ${f.about(d.t.revenue)} ವ್ಯಾಪಾರ ಆಯ್ತು.`].map((sold, i) => (d, f) => (d.t.saleCount ? sold : T.NO_SALES[i])(d, f)),
  SALES_PRODUCT: [
    (d, f) => (d.quantity ? `${f.period(d.period)} you sold ${f.qty(d.quantity, d.product.baseUnit)} of ${f.name(d.product)} for ${f.about(d.revenue)}.` : `${f.period(d.period)} no ${f.name(d.product)} was sold.`), (d, f) => (d.quantity ? `${f.period(d.period)} ${f.qty(d.quantity, d.product.baseUnit)} ${f.name(d.product)} बिका, ${f.about(d.revenue)} का।` : `${f.period(d.period)} ${f.name(d.product)} की बिक्री नहीं हुई।`),
    (d, f) => (d.quantity ? `${f.period(d.period)} ${f.qty(d.quantity, d.product.baseUnit)} ${f.name(d.product)} विकलं, ${f.about(d.revenue)} ला.` : `${f.period(d.period)} ${f.name(d.product)} ची विक्री झाली नाही.`), (d, f) => (d.quantity ? `${f.period(d.period)} ${f.qty(d.quantity, d.product.baseUnit)} ${f.name(d.product)} ಹೋಯ್ತು, ${f.about(d.revenue)} ಗೆ.` : `${f.period(d.period)} ${f.name(d.product)} ಮಾರಾಟ ಆಗಿಲ್ಲ.`),
  ],
  EXPENSES: [
    (d, f) => `${f.period(d.period)} you spent ${d.amount ? f.about(d.amount) : 'nothing'}${d.category ? ` on ${f.category(d.category).toLowerCase()}` : ''}.`, (d, f) => `${f.period(d.period)} ${d.category ? `${f.category(d.category)}: ` : ''}${d.amount ? `${f.about(d.amount)} खर्च हुए।` : 'कोई खर्च नहीं हुआ।'}`,
    (d, f) => `${f.period(d.period)} ${d.category ? `${f.category(d.category)}: ` : ''}${d.amount ? `${f.about(d.amount)} खर्च झाले.` : 'काही खर्च झाला नाही.'}`, (d, f) => `${f.period(d.period)} ${d.category ? `${f.category(d.category)}: ` : ''}${d.amount ? `${f.about(d.amount)} ಖರ್ಚಾಯ್ತು.` : 'ಏನೂ ಖರ್ಚಾಗಿಲ್ಲ.'}`,
  ],
  PROFIT: four((d, f) => (quiet(d) ? T.NO_SALES[f.i](d, f) : `${f.period(d.period)} ${result(d, f)}`)),
  SUMMARY: four((d, f) => (quiet(d) ? T.NO_SALES[f.i](d, f) : `${T.SALES[f.i](d, f)} ${result(d, f).replace(/^y/, 'Y')}`)),
  INCOMPLETE: [(d, f) => ` Goods sold for ${f.about(d.amount)} are not counted in this, because I don't know what you paid for them.`, (d, f) => ` ${f.about(d.amount)} की बिक्री इसमें नहीं जोड़ी, क्योंकि वो माल कितने में लिया था, पता नहीं।`, (d, f) => ` ${f.about(d.amount)} ची विक्री यात धरली नाही, कारण तो माल कितीला घेतला ते माहीत नाही.`, (d, f) => ` ${f.about(d.amount)} ವ್ಯಾಪಾರ ಇದರಲ್ಲಿ ಸೇರಿಲ್ಲ, ಆ ಸಾಮಾನು ಎಷ್ಟಕ್ಕೆ ತಂದ್ರಿ ಗೊತ್ತಿಲ್ಲ.`],
  LOW: [(d, f) => `Buy these soon: ${lowList(d, f)}.`, (d, f) => `ये माल मँगवा लीजिए: ${lowList(d, f)}।`, (d, f) => `हा माल मागवून घ्या: ${lowList(d, f)}.`, (d, f) => `ಈ ಸಾಮಾನು ತರಿಸಿಕೊಳ್ಳಿ: ${lowList(d, f)}.`],
  LOW_NONE: [() => 'You have enough of everything.', () => 'सब माल ठीक है, कुछ कम नहीं है।', () => 'सगळा माल पुरेसा आहे, काही कमी नाही.', () => 'ಎಲ್ಲಾ ಸಾಮಾನು ಸಾಕಷ್ಟಿದೆ, ಏನೂ ಕಮ್ಮಿ ಇಲ್ಲ.'],
  BEST: [(d, f) => `${f.period(d.period)} ${f.name(d.top)} sold the most: ${f.qty(d.top.quantity, d.top.unit)}, for ${f.about(d.top.revenue)}.`, (d, f) => `${f.period(d.period)} सबसे ज़्यादा ${f.name(d.top)} बिका: ${f.qty(d.top.quantity, d.top.unit)}, ${f.about(d.top.revenue)} का।`, (d, f) => `${f.period(d.period)} सगळ्यात जास्त ${f.name(d.top)} विकलं: ${f.qty(d.top.quantity, d.top.unit)}, ${f.about(d.top.revenue)} ला.`, (d, f) => `${f.period(d.period)} ಎಲ್ಲಕ್ಕಿಂತ ಜಾಸ್ತಿ ${f.name(d.top)} ಹೋಯ್ತು: ${f.qty(d.top.quantity, d.top.unit)}, ${f.about(d.top.revenue)} ಗೆ.`],
  NO_SALES: [(d, f) => `${f.period(d.period)} nothing has been sold yet.`, (d, f) => `${f.period(d.period)} कुछ नहीं बिका।`, (d, f) => `${f.period(d.period)} काही विकलं नाही.`, (d, f) => `${f.period(d.period)} ಏನೂ ಮಾರಾಟ ಆಗಿಲ್ಲ.`],
  ACTIVE: [(d, f) => `This is ${f.name(d.product)}. Did it come in, or did you sell it? How many?`, (d, f) => `ये ${f.name(d.product)} है। माल आया या बेचा? कितना?`, (d, f) => `हे ${f.name(d.product)} आहे. माल आला की विकला? किती?`, (d, f) => `ಇದು ${f.name(d.product)}. ಸಾಮಾನು ಬಂತಾ, ಮಾರಿದ್ರಾ? ಎಷ್ಟು?`],
  NOT_UNDERSTOOD: [() => 'Sorry, I didn\'t get that. Say it like this: "sold 5 kilo rice for 350 rupees".', () => 'माफ़ कीजिए, समझ नहीं आया। ऐसे बोलिए: "5 किलो चावल 350 रुपये में बेचा"।', () => 'माफ करा, समजलं नाही. असं बोला: "5 किलो तांदूळ 350 रुपयांना विकला".', () => 'ಕ್ಷಮಿಸಿ, ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಹೀಗೆ ಹೇಳಿ: "5 ಕೆಜಿ ಅಕ್ಕಿ 350 ರೂಪಾಯಿಗೆ ಮಾರಿದೆ".'],
  NOTHING_PENDING: [() => 'There is nothing to write just now. Tell me what you sold or bought.', () => 'अभी लिखने को कुछ नहीं है। बताइए, क्या बेचा या खरीदा?', () => 'आत्ता लिहायला काही नाही. सांगा, काय विकलं किंवा घेतलं?', () => 'ಈಗ ಬರೆಯೋಕೆ ಏನೂ ಇಲ್ಲ. ಹೇಳಿ, ಏನು ಮಾರಿದ್ರಿ ಅಥವಾ ತಂದ್ರಿ?'],
  LANGUAGE_SET: [() => "Okay, let's talk in English.", () => 'ठीक है, अब हिंदी में बात करते हैं।', () => 'बरं, आता मराठीत बोलूया.', () => 'ಸರಿ, ಈಗ ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡೋಣ.'],
  YES_NO_HINT: [() => ' Say yes or no.', () => ' हाँ या ना बोलिए।', () => ' हो किंवा नाही म्हणा.', () => ' ಹೌದು ಅಥವಾ ಬೇಡ ಅನ್ನಿ.'],
};
const LABELS = {
  sell_available: [(d, f) => `Sell only ${f.qty(d.available, d.product.baseUnit)}`, (d, f) => `सिर्फ ${f.qty(d.available, d.product.baseUnit)} बेचें`, (d, f) => `फक्त ${f.qty(d.available, d.product.baseUnit)} विका`, (d, f) => `${f.qty(d.available, d.product.baseUnit)} ಮಾತ್ರ ಮಾರಿ`],
  adjust: [() => 'I had more', () => 'ज़्यादा था', () => 'जास्त होतं', () => 'ಜಾಸ್ತಿ ಇತ್ತು'],
  cancel: [() => 'Leave it', () => 'रहने दो', () => 'राहू दे', () => 'ಬೇಡ'],
  dont_know: [() => "I don't know the price", () => 'दाम पता नहीं', () => 'भाव माहीत नाही', () => 'ರೇಟ್ ಗೊತ್ತಿಲ್ಲ'],
  no_product: [() => 'No item, only money', () => 'सिर्फ पैसे लिखो', () => 'फक्त पैसे लिहा', () => 'ದುಡ್ಡು ಮಾತ್ರ ಬರಿ'],
  new_product: [(d) => `New item: ${d.name}`, (d) => `नया माल: ${d.name}`, (d) => `नवीन माल: ${d.name}`, (d) => `ಹೊಸ ಸಾಮಾನು: ${d.name}`],
};
const render = (table) => (code, data, lang) => { const f = fmt(lang); return table[code][f.i](data ?? {}, f); };
export const say = render(T);
export const label = render(LABELS);
