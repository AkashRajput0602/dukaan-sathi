export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', speech: 'en-IN' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', speech: 'hi-IN' },
  { code: 'mr', name: 'Marathi', native: 'मराठी', speech: 'mr-IN' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', speech: 'bn-IN' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', speech: 'ta-IN' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', speech: 'te-IN' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', speech: 'kn-IN' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', speech: 'ml-IN' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', speech: 'gu-IN' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: 'pa-IN' },
];

export const langByCode = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

/** Example sentences. Languages without their own set show the English ones. */
export const SAMPLES = {
  en: ['Bought 20 kilo rice for 1000 rupees', 'Sold 5 kilo rice for 350 rupees', 'Paid 500 rupees electricity bill', 'How much rice is left?', 'What is my profit today?'],
  hi: ['20 किलो चावल खरीदा, 1000 रुपये दिए', '5 किलो चावल 350 रुपये में बेचा', 'आज बिजली का बिल 500 रुपये दिया', 'कितना चावल बचा है?', 'आज कितना मुनाफा हुआ?'],
  mr: ['20 किलो तांदूळ 1000 रुपयांना घेतला', '5 किलो तांदूळ 350 रुपयांना विकला', 'आज वीज बिल 500 रुपये भरले', 'किती तांदूळ शिल्लक आहे?', 'आज किती नफा झाला?'],
  kn: ['20 ಕೆಜಿ ಅಕ್ಕಿ 1000 ರೂಪಾಯಿಗೆ ಖರೀದಿಸಿದೆ', '5 ಕೆಜಿ ಅಕ್ಕಿ 350 ರೂಪಾಯಿಗೆ ಮಾರಿದೆ', 'ಇಂದು ವಿದ್ಯುತ್ ಬಿಲ್ 500 ರೂಪಾಯಿ ಕಟ್ಟಿದೆ', 'ಎಷ್ಟು ಅಕ್ಕಿ ಉಳಿದಿದೆ?', 'ಇಂದು ಎಷ್ಟು ಲಾಭ ಆಯಿತು?'],
};
