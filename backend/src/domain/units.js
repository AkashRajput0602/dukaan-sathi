import { round3 } from './money.js';

/** dimension + factor to that dimension's reference unit. packet/box/bundle have no fixed size. */
export const UNITS = {
  kg: { dim: 'mass', factor: 1 }, gram: { dim: 'mass', factor: 0.001 },
  litre: { dim: 'volume', factor: 1 }, ml: { dim: 'volume', factor: 0.001 },
  piece: { dim: 'count', factor: 1 }, dozen: { dim: 'count', factor: 12 },
  packet: { dim: 'packet', factor: 1 }, box: { dim: 'box', factor: 1 }, bundle: { dim: 'bundle', factor: 1 },
};
export const UNIT_NAMES = Object.keys(UNITS);

const WORDS = {
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramme', 'किलो', 'किलोग्राम', 'किग्रा', 'केजी', 'ಕೆಜಿ', 'ಕಿಲೋ', 'ಕಿಲೊ', 'ಕೆ.ಜಿ', 'কেজি', 'কিলো', 'கிலோ', 'కిలో', 'కిలోలు', 'കിലോ', 'કિલો', 'ਕਿਲੋ'],
  gram: ['g', 'gm', 'gms', 'gram', 'grams', 'ग्राम', 'ग्रॅम', 'ಗ್ರಾಂ', 'গ্রাম', 'கிராம்', 'గ్రాములు', 'గ్రాము', 'ഗ്രാം', 'ગ્રામ', 'ਗ੍ਰਾਮ'],
  litre: ['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters', 'लीटर', 'लिटर', 'ಲೀಟರ್', 'লিটার', 'லிட்டர்', 'లీటర్', 'లీటర్లు', 'ലിറ്റർ', 'લિટર', 'ਲੀਟਰ'],
  ml: ['ml', 'mls', 'millilitre', 'milliliter', 'एमएल', 'मिली', 'ಎಂಎಲ್', 'ಮಿಲಿ'],
  packet: ['packet', 'packets', 'pack', 'packs', 'pkt', 'pkts', 'pouch', 'पैकेट', 'पॅकेट', 'पाकीट', 'पाकिट', 'पाकिटे', 'पुडा', 'पुडे', 'पैकेट्स', 'ಪ್ಯಾಕೆಟ್', 'ಪ್ಯಾಕೆಟ್‌ಗಳು', 'ಪಾಕೆಟ್', 'প্যাকেট', 'பாக்கெட்', 'ప్యాకెట్', 'ప్యాకెట్లు', 'പാക്കറ്റ്', 'પેકેટ', 'ਪੈਕਟ'],
  piece: ['piece', 'pieces', 'pc', 'pcs', 'nos', 'nag', 'पीस', 'नग', 'ಪೀಸ್', 'ತುಂಡು', 'পিস', 'துண்டு', 'ముక్క', 'પીસ', 'ਪੀਸ'],
  box: ['box', 'boxes', 'carton', 'cartons', 'peti', 'dabba', 'डिब्बा', 'डिब्बे', 'बॉक्स', 'पेटी', 'ಬಾಕ್ಸ್', 'ಪೆಟ್ಟಿಗೆ'],
  dozen: ['dozen', 'dozens', 'darjan', 'दर्जन', 'डझन', 'ಡಜನ್'],
  bundle: ['bundle', 'bundles', 'gaddi', 'judi', 'बंडल', 'गड्डी', 'जुडी', 'ಕಟ್ಟು', 'ಬಂಡಲ್'],
};
const LOOKUP = new Map(Object.entries(WORDS).flatMap(([unit, words]) => words.map((w) => [w.normalize('NFC'), unit])));

/** "kilo" -> "kg". Returns null for anything that is not a supported unit. */
export const normalizeUnit = (word) => (word ? LOOKUP.get(String(word).normalize('NFC').toLowerCase().trim().replace(/\.$/, '')) ?? null : null);

/**
 * Converts to the product's base unit. Uses the product's own packaging list for pack sizes
 * ([{ unit: 'box', quantity: 24 }] = one box holds 24 base units); never assumes a pack size.
 * Returns null when there is no defined conversion.
 */
export function toBaseUnit(quantity, unit, baseUnit, packaging = []) {
  const from = UNITS[unit];
  const to = UNITS[baseUnit];
  if (!from || !to) return null;
  if (unit === baseUnit) return round3(quantity);
  const pack = packaging.find((p) => p.unit === unit);
  if (pack?.quantity > 0) return round3(quantity * pack.quantity);
  if (from.dim === to.dim) return round3((quantity * from.factor) / to.factor);
  return null;
}
