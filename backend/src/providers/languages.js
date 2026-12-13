/**
 * What each language can actually do. Speech input, replies and speech output have different coverage,
 * so clients read this registry instead of assuming. Source: docs.sarvam.ai, 13 Dec 2026.
 * stt = Saaras v4, tts = Bulbul v4 Flash, replies = reviewed-in-code reply templates, ui = translated app labels.
 */
const l = (code, name, native, o = {}) => ({ code, name, native, locale: `${code}-IN`, stt: true, tts: true, replies: false, ui: false, ...o });
export const LANGUAGES = [
  l('hi', 'Hindi', 'हिन्दी', { replies: true, ui: true }), l('mr', 'Marathi', 'मराठी', { replies: true, ui: true }),
  l('kn', 'Kannada', 'ಕನ್ನಡ', { replies: true, ui: true }), l('en', 'English', 'English', { replies: true, ui: true }),
  l('bn', 'Bengali', 'বাংলা'), l('ta', 'Tamil', 'தமிழ்'), l('te', 'Telugu', 'తెలుగు'), l('gu', 'Gujarati', 'ગુજરાતી'), l('pa', 'Punjabi', 'ਪੰਜਾਬੀ'), l('ml', 'Malayalam', 'മലയാളം'),
];
export const languageOf = (code) => LANGUAGES.find((x) => x.code === String(code ?? '').split('-')[0].toLowerCase()) ?? LANGUAGES.find((x) => x.code === 'en');
