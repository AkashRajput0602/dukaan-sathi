import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agreesToChange, isHadMore, isJustThat, isNo, isYes } from '../src/assistant/ruleIntent.js';
import { forSpeech, say } from '../src/assistant/replies.js';
import { askedLanguage, spokenLanguage } from '../src/assistant/spokenLanguage.js';

test('everyday answers to "shall I write it down?"', () => {
  for (const t of ['haan', 'haan likh do', 'लिख दो', 'हाँ भैया', 'कर दो ना', 'हो, लिहून ठेवा', 'ಹೌದು ಬರೆದುಕೊಳ್ಳಿ', 'yes']) { assert.ok(isYes(t), t); assert.ok(!isNo(t), t); }
  for (const t of ['ना', 'mat likho', 'मत लिखो', 'रहने दो', 'राहू दे', 'नको', 'ಬೇಡ', 'no']) { assert.ok(isNo(t), t); assert.ok(!isYes(t), t); }
});

test('"remove it" and "change it" never agree to save a sale', () => {
  for (const t of ['hata do', 'हटा दो', 'badal do', 'बदल दो']) { assert.ok(!isYes(t), t); assert.ok(!agreesToChange(t, 'sale'), t); }
  assert.ok(agreesToChange('हटा दो', 'reversal')); assert.ok(agreesToChange('हाँ बदल दो', 'correction')); assert.ok(!agreesToChange('बदल दो', 'reversal')); assert.ok(!agreesToChange('मत हटाओ', 'reversal'));
});

test('answers about a shortage', () => {
  for (const t of ['ज़्यादा था', 'zyada tha', 'जास्त होतं', 'ಜಾಸ್ತಿ ಇತ್ತು', 'had more']) assert.ok(isHadMore(t), t);
  for (const t of ['उतना ही बेच दो', 'तेवढंच विका', 'ಅಷ್ಟೇ ಮಾರಿ']) { assert.ok(isJustThat(t), t); assert.ok(!isHadMore(t), t); }
});

test('the language of a sentence is recognised, and unclear ones are left alone', () => {
  const cases = { hi: ['5 किलो चावल 350 रुपये में बेचा', 'Aaj maine 20 kilo gehun becha', 'kitna chawal bacha hai'], mr: ['5 किलो तांदूळ 350 रुपयांना विकला', 'आज किती नफा झाला?', 'kiti tandul shillak aahe'], kn: ['ಎಷ್ಟು ಅಕ್ಕಿ ಉಳಿದಿದೆ?', 'eshtu akki ulidide'], en: ['How much rice is left?', 'What is my profit today?'] };
  for (const [lang, list] of Object.entries(cases)) for (const t of list) assert.equal(spokenLanguage(t), lang, t);
  for (const t of ['haan', '20 packet 12 rupaye', 'rice sale 350', 'Maggi', '']) assert.equal(spokenLanguage(t), null, t);
  assert.equal(askedLanguage('marathi madhe bola'), 'mr'); assert.equal(askedLanguage('हिंदी में बात करो'), 'hi'); assert.equal(askedLanguage('ಕನ್ನಡ'), 'kn');
  for (const t of ['5 hindi books sold', 'english newspaper ka bill diya', '']) assert.equal(askedLanguage(t), null, t);
});

test('amounts are written for a voice, and answers say "about" when rounded', () => {
  const p = { name: 'Rice', catalogueKey: 'rice', baseUnit: 'kg', stock: { qty: 3 } };
  const sold = { product: p, quantity: 5, unit: 'kg', totalAmount: 1350.5 };
  assert.match(say('CONFIRM_SALE', sold, 'hi'), /₹1,350.5/); // an entry is never rounded
  assert.match(forSpeech(say('CONFIRM_SALE', sold, 'hi'), 'hi'), /1350.5 रुपये में/);
  assert.match(forSpeech(say('CONFIRM_SALE', sold, 'mr'), 'mr'), /1350.5 रुपयांना/);
  assert.match(forSpeech(say('CONFIRM_SALE', sold, 'kn'), 'kn'), /1350.5 ರೂಪಾಯಿಗೆ/);
  const t = { revenue: 1220, grossProfit: 307.28, expenses: 520, netProfit: -212.72 };
  assert.match(say('PROFIT', { period: 'today', t }, 'hi'), /करीब ₹307.*₹520 खर्च.*करीब ₹213 का घाटा/);
  for (const lang of ['en', 'hi', 'mr', 'kn']) assert.doesNotMatch(forSpeech(say('PROFIT', { period: 'today', t }, lang), lang), /₹|-|,\d|gross|net/);
});
