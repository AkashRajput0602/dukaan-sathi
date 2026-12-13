/**
 * Canonical loose goods with regional names (Latin, Devanagari, Kannada). Used to recognise a spoken name and to
 * suggest aliases for new products. Distinct goods stay distinct: wheat and wheat flour are separate entries.
 */
const e = (key, name, category, baseUnit, aliases) => ({ key, name, category, baseUnit, aliases });
export const CATALOGUE = [
  e('rice', 'Rice', 'Grains', 'kg', ['rice', 'chawal', 'chaval', 'chaawal', 'tandul', 'tandool', 'akki', 'चावल', 'तांदूळ', 'तांदुळ', 'ಅಕ್ಕಿ', 'চাল', 'அரிசி', 'బియ్యం', 'ચોખા', 'ਚਾਵਲ', 'ਚੌਲ', 'അരി']),
  e('wheat', 'Wheat', 'Grains', 'kg', ['wheat', 'gehu', 'gehun', 'genhu', 'gahu', 'godhi', 'गेहूं', 'गेहूँ', 'गेहु', 'गहू', 'ಗೋಧಿ', 'গম', 'கோதுமை', 'గోధుమలు', 'ઘઉં', 'ਕਣਕ']),
  e('wheat_flour', 'Wheat flour', 'Grains', 'kg', ['wheat flour', 'atta', 'aata', 'ata', 'gehu ka atta', 'godhi hittu', 'ganhache pith', 'gavhache pith', 'आटा', 'गेहूं का आटा', 'गव्हाचे पीठ', 'कणिक', 'ಗೋಧಿ ಹಿಟ್ಟು', 'আটা', 'கோதுமை மாவு', 'గోధుమ పిండి', 'લોટ', 'ਆਟਾ']),
  e('maida', 'Maida', 'Grains', 'kg', ['maida', 'refined flour', 'मैदा', 'ಮೈದಾ']),
  e('besan', 'Besan', 'Grains', 'kg', ['besan', 'gram flour', 'kadale hittu', 'बेसन', 'ಕಡಲೆ ಹಿಟ್ಟು']),
  e('rava', 'Rava', 'Grains', 'kg', ['rava', 'suji', 'sooji', 'semolina', 'सूजी', 'रवा', 'ರವೆ']),
  e('poha', 'Poha', 'Grains', 'kg', ['poha', 'pohe', 'avalakki', 'flattened rice', 'पोहा', 'पोहे', 'ಅವಲಕ್ಕಿ']),
  e('jowar', 'Jowar', 'Grains', 'kg', ['jowar', 'jwari', 'jola', 'ज्वार', 'ज्वारी', 'ಜೋಳ']),
  e('bajra', 'Bajra', 'Grains', 'kg', ['bajra', 'bajri', 'sajje', 'बाजरा', 'बाजरी', 'ಸಜ್ಜೆ']),
  e('sugar', 'Sugar', 'Essentials', 'kg', ['sugar', 'cheeni', 'chini', 'shakkar', 'sakhar', 'sakkare', 'चीनी', 'शक्कर', 'साखर', 'ಸಕ್ಕರೆ', 'চিনি', 'சர்க்கரை', 'చక్కెర', 'ખાંડ', 'ਖੰਡ']),
  e('jaggery', 'Jaggery', 'Essentials', 'kg', ['jaggery', 'gud', 'gur', 'gul', 'bella', 'गुड़', 'गूळ', 'ಬೆಲ್ಲ']),
  e('salt', 'Salt', 'Essentials', 'kg', ['salt', 'namak', 'mith', 'meeth', 'uppu', 'नमक', 'मीठ', 'ಉಪ್ಪು']),
  e('tea', 'Tea', 'Essentials', 'kg', ['tea', 'chai patti', 'chaha', 'chaha powder', 'chai pudi', 'चाय पत्ती', 'चायपत्ती', 'चहा', 'ಚಹಾ ಪುಡಿ']),
  e('lentils', 'Lentils', 'Pulses', 'kg', ['lentils', 'lentil', 'dal', 'daal', 'bele', 'दाल', 'डाळ', 'ಬೇಳೆ', 'ডাল', 'பருப்பு', 'పప్పు', 'દાળ', 'ਦਾਲ']),
  e('toor_dal', 'Toor dal', 'Pulses', 'kg', ['toor dal', 'tur dal', 'arhar dal', 'togari bele', 'तूर दाल', 'अरहर दाल', 'तुरीची डाळ', 'तूर डाळ', 'ತೊಗರಿ ಬೇಳೆ']),
  e('moong_dal', 'Moong dal', 'Pulses', 'kg', ['moong dal', 'mung dal', 'hesaru bele', 'मूंग दाल', 'मूग डाळ', 'ಹೆಸರು ಬೇಳೆ']),
  e('chana_dal', 'Chana dal', 'Pulses', 'kg', ['chana dal', 'kadale bele', 'चना दाल', 'हरभरा डाळ', 'ಕಡಲೆ ಬೇಳೆ']),
  e('urad_dal', 'Urad dal', 'Pulses', 'kg', ['urad dal', 'uddina bele', 'उड़द दाल', 'उडीद डाळ', 'ಉದ್ದಿನ ಬೇಳೆ']),
  e('chickpeas', 'Chickpeas', 'Pulses', 'kg', ['chickpeas', 'chickpea', 'chana', 'chane', 'kadale', 'harbhara', 'चना', 'चने', 'हरभरा', 'ಕಡಲೆ']),
  e('rajma', 'Rajma', 'Pulses', 'kg', ['rajma', 'kidney beans', 'राजमा', 'ರಾಜ್ಮಾ']),
  e('onion', 'Onion', 'Vegetables', 'kg', ['onion', 'onions', 'pyaz', 'pyaaz', 'kanda', 'eerulli', 'irulli', 'प्याज', 'प्याज़', 'कांदा', 'कांदे', 'ಈರುಳ್ಳಿ']),
  e('potato', 'Potato', 'Vegetables', 'kg', ['potato', 'potatoes', 'aloo', 'alu', 'aalu', 'batata', 'alugadde', 'आलू', 'बटाटा', 'बटाटे', 'ಆಲೂಗಡ್ಡೆ']),
  e('tomato', 'Tomato', 'Vegetables', 'kg', ['tomato', 'tomatoes', 'tamatar', 'टमाटर', 'टोमॅटो', 'ಟೊಮೆಟೊ', 'ಟೊಮ್ಯಾಟೊ']),
  e('groundnut', 'Groundnut', 'Essentials', 'kg', ['groundnut', 'peanut', 'peanuts', 'moongfali', 'mungfali', 'shengdana', 'shengdane', 'kadalekai', 'मूंगफली', 'शेंगदाणे', 'ಕಡಲೆಕಾಯಿ']),
  e('milk', 'Milk', 'Dairy', 'litre', ['milk', 'doodh', 'dudh', 'haalu', 'दूध', 'ಹಾಲು']),
  e('oil', 'Cooking oil', 'Essentials', 'litre', ['cooking oil', 'oil', 'tel', 'enne', 'तेल', 'ಎಣ್ಣೆ']),
  e('eggs', 'Eggs', 'Dairy', 'piece', ['eggs', 'egg', 'anda', 'ande', 'andi', 'motte', 'अंडा', 'अंडे', 'अंडी', 'ಮೊಟ್ಟೆ']),
];
export const CATEGORIES = ['Grains', 'Pulses', 'Essentials', 'Vegetables', 'Dairy', 'Snacks', 'Beverages', 'Household', 'Personal care', 'Other'];
export const catalogueByKey = (key) => CATALOGUE.find((c) => c.key === key) ?? null;

/** Names used in replies: [hi, mr, kn]. Machine-written; have a native speaker review them. */
const DISPLAY = {
  rice: ['चावल', 'तांदूळ', 'ಅಕ್ಕಿ'], wheat: ['गेहूं', 'गहू', 'ಗೋಧಿ'], wheat_flour: ['आटा', 'गव्हाचे पीठ', 'ಗೋಧಿ ಹಿಟ್ಟು'], maida: ['मैदा', 'मैदा', 'ಮೈದಾ'], besan: ['बेसन', 'बेसन', 'ಕಡಲೆ ಹಿಟ್ಟು'],
  rava: ['सूजी', 'रवा', 'ರವೆ'], poha: ['पोहा', 'पोहे', 'ಅವಲಕ್ಕಿ'], jowar: ['ज्वार', 'ज्वारी', 'ಜೋಳ'], bajra: ['बाजरा', 'बाजरी', 'ಸಜ್ಜೆ'], sugar: ['चीनी', 'साखर', 'ಸಕ್ಕರೆ'], jaggery: ['गुड़', 'गूळ', 'ಬೆಲ್ಲ'],
  salt: ['नमक', 'मीठ', 'ಉಪ್ಪು'], tea: ['चाय पत्ती', 'चहा', 'ಚಹಾ ಪುಡಿ'], lentils: ['दाल', 'डाळ', 'ಬೇಳೆ'], toor_dal: ['तूर दाल', 'तूर डाळ', 'ತೊಗರಿ ಬೇಳೆ'], moong_dal: ['मूंग दाल', 'मूग डाळ', 'ಹೆಸರು ಬೇಳೆ'],
  chana_dal: ['चना दाल', 'हरभरा डाळ', 'ಕಡಲೆ ಬೇಳೆ'], urad_dal: ['उड़द दाल', 'उडीद डाळ', 'ಉದ್ದಿನ ಬೇಳೆ'], chickpeas: ['चना', 'हरभरा', 'ಕಡಲೆ'], rajma: ['राजमा', 'राजमा', 'ರಾಜ್ಮಾ'], onion: ['प्याज', 'कांदा', 'ಈರುಳ್ಳಿ'],
  potato: ['आलू', 'बटाटा', 'ಆಲೂಗಡ್ಡೆ'], tomato: ['टमाटर', 'टोमॅटो', 'ಟೊಮೆಟೊ'], groundnut: ['मूंगफली', 'शेंगदाणे', 'ಕಡಲೆಕಾಯಿ'], milk: ['दूध', 'दूध', 'ಹಾಲು'], oil: ['तेल', 'तेल', 'ಎಣ್ಣೆ'], eggs: ['अंडे', 'अंडी', 'ಮೊಟ್ಟೆ'],
};
export const displayName = (product, lang) => DISPLAY[product?.catalogueKey]?.[['hi', 'mr', 'kn'].indexOf(lang)] ?? product?.name ?? '';
