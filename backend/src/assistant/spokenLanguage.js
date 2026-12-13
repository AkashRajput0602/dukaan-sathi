/**
 * Works out which language a sentence is in, so the assistant can answer the way it was spoken to.
 * It looks for small everyday words that belong to one language only. Words shared by two ("aaj", "kilo", "nafa")
 * are left out on purpose. Returns null when there is no clear sign, and the conversation keeps its language.
 */
const set = (s) => new Set(s.split(' ').map((w) => w.normalize('NFC')));
const SIGNS = {
  hi: set('hai hain tha thi kitna kitne kitni kharida kharidi kharide becha bechi beche diya diye liya liye mein maine mera meri munafa munaafa bacha bachi kya batao nahi chawal gehun है हैं था थी कितना कितने कितनी खरीदा खरीदी खरीदे बेचा बेची बेचे दिया दिए दिये लिया लिए में मैंने मेरा मेरी मुनाफा मुनाफ़ा बचा बची क्या बताओ नहीं चावल गेहूं गेहूँ को ने से और'),
  mr: set('aahe ahe aahet kiti ghetla ghetle ghetli vikla vikle vikli dile dila zala zale jhala jhale shillak tandul rupayanna mala maza majha kay sanga aani urla urle आहे आहेत किती घेतला घेतले घेतली घेतलं विकला विकले विकली विकलं दिले दिला दिलं झाला झाले झाली झालं शिल्लक तांदूळ रुपयांना मला माझा माझी काय सांगा आणि नाही उरला उरले उरलं भरले गहू'),
  kn: set('eshtu akki maride maaride maridde ivattu ivatthu rupayige kottide kotte bandide banthu ulidide ulidhide helu yaava nanna tande konde'),
  en: set('the how much many what is are my me did i we of was were have left show tell sold bought paid for today yesterday'),
};
const SCRIPTS = [['kn', /[ಀ-೿]/g], ['bn', /[ঀ-৿]/g], ['pa', /[਀-੿]/g], ['gu', /[઀-૿]/g], ['ta', /[஀-௿]/g], ['te', /[ఀ-౿]/g], ['ml', /[ഀ-ൿ]/g]];

export function spokenLanguage(text) {
  const t = String(text ?? '').normalize('NFC').toLowerCase();
  for (const [code, re] of SCRIPTS) if ((t.match(re) ?? []).length >= 3) return code;
  const words = t.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  const score = Object.fromEntries(Object.entries(SIGNS).map(([code, w]) => [code, words.filter((x) => w.has(x)).length]));
  const [first, second] = ['hi', 'mr', 'kn'].sort((a, b) => score[b] - score[a]);
  if (score[first]) return score[first] > score[second] ? first : null;
  return score.en >= 2 ? 'en' : null; // shopkeepers mix English words into every language, so one is not a sign
}

const NAMES = [['hi', /\bhindi\b|हिंदी|हिन्दी|ಹಿಂದಿ/u], ['mr', /\bmarathi|मराठी|ಮರಾಠಿ/u], ['kn', /\bkannada|कन्नड|कानडी|ಕನ್ನಡ/u], ['en', /\benglish\b|इंग्लिश|इंग्रजी|अंग्रेज़ी|अंग्रेजी|ಇಂಗ್ಲಿಷ್|ಇಂಗ್ಲೀಷ್/u]];
const TALK = /\b(speak|talk|bol\w*|baat|matad\w*|maatad\w*|maatha\w*)\b|बोल|बात|ಮಾತ/u;
/** "Marathi mein bolo", or just "Marathi": a request to change the language, not an entry. */
export function askedLanguage(text) {
  const t = String(text ?? '').normalize('NFC').toLowerCase().trim();
  const words = t.split(/\s+/).length;
  if (words > 6 || /\p{Nd}/u.test(t) || (words > 2 && !TALK.test(t))) return null;
  return NAMES.find(([, re]) => re.test(t))?.[0] ?? null;
}
