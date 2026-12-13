import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTransaction, extractAmount, normalizeDigits } from '../src/services/ai/ruleParser.js';

const NOW = new Date('2026-11-28T10:00:00Z');
const p = (t, known = []) => parseTransaction(t, { today: NOW, knownCustomers: known });

test('digit normalization', () => {
  assert.equal(normalizeDigits('५०० ৫০০ ౫౦౦'), '500 500 500');
});

test('amount extraction', () => {
  assert.equal(extractAmount('sold goods worth 1,250 rupees'), 1250);
  assert.equal(extractAmount('५ हजार रुपये'), 5000);
  assert.equal(extractAmount('five hundred rupees'), 500);
  assert.equal(extractAmount('पाँच सौ रुपये'), 500);
  assert.equal(extractAmount('1.5 lakh'), 150000);
  assert.equal(extractAmount('no number here'), null);
});

const SALES = {
  en: 'I sold groceries worth 500 rupees today.',
  hi: 'आज मैंने ५०० रुपये का सामान बेचा।',
  mr: 'आज मी ५०० रुपयांची विक्री केली.',
  bn: 'আজ আমি ৫০০ টাকার জিনিস বিক্রি করেছি।',
  ta: 'இன்று நான் 500 ரூபாய்க்கு பொருட்கள் விற்றேன்.',
  te: 'ఈ రోజు నేను 500 రూపాయల సరుకులు అమ్మాను.',
  kn: 'ಇಂದು ನಾನು 500 ರೂಪಾಯಿ ಮಾರಾಟ ಮಾಡಿದೆ.',
  ml: 'ഇന്ന് ഞാൻ 500 രൂപയുടെ സാധനങ്ങൾ വിറ്റു.',
  gu: 'આજે મેં 500 રૂપિયાનો સામાન વેચ્યો.',
  pa: 'ਅੱਜ ਮੈਂ 500 ਰੁਪਏ ਦਾ ਸਮਾਨ ਵੇਚਿਆ।',
};
for (const [lang, phrase] of Object.entries(SALES)) {
  test(`sale in ${lang}`, () => {
    const r = p(phrase);
    assert.equal(r.type, 'sale');
    assert.equal(r.amount, 500);
    assert.equal(r.paymentStatus, 'paid');
  });
}

test('english description extraction', () => {
  assert.equal(p(SALES.en).description, 'groceries');
});

test('expense', () => {
  assert.equal(p('I bought stock worth 300 rupees').type, 'expense');
  assert.equal(p('आज मैंने ३०० रुपये का सामान खरीदा').type, 'expense');
  assert.equal(p('shop rent 5000').type, 'expense');
});

test('credit with customer', () => {
  const r = p('Gave groceries worth 200 rupees to Ramesh on credit');
  assert.equal(r.type, 'credit');
  assert.equal(r.customerName, 'Ramesh');
  assert.equal(r.paymentStatus, 'unpaid');
  const h = p('रमेश को २०० रुपये उधार दिया');
  assert.equal(h.type, 'credit');
  assert.equal(h.customerName, 'रमेश');
  const m = p('सुरेशला ४०० रुपये उधार दिले');
  assert.equal(m.type, 'credit');
  assert.equal(m.customerName, 'सुरेश');
});

test('payment received', () => {
  const r = p('Received 150 rupees from Suresh');
  assert.equal(r.type, 'payment_received');
  assert.equal(r.customerName, 'Suresh');
  assert.equal(r.amount, 150);
});

test('known customers match lowercase speech output', () => {
  assert.equal(p('received 100 from ramesh', ['Ramesh']).customerName, 'Ramesh');
});

test('missing amount and missing customer are flagged, never silently accepted', () => {
  const r = p('Gave goods on credit');
  assert.equal(r.amount, null);
  assert.ok(r.warnings.includes('AMOUNT_MISSING'));
  assert.ok(r.warnings.includes('CUSTOMER_MISSING'));
  assert.equal(r.confidence, 'low');
});

test('unknown sentence is low confidence', () => {
  const r = p('hello how are you 40');
  assert.equal(r.confidence, 'low');
  assert.equal(r.type, null);
  assert.ok(r.warnings.includes('TYPE_UNKNOWN'));
});

test('yesterday shifts date', () => {
  const r = p('yesterday I sold 200 rupees of rice');
  assert.equal(new Date(r.date).getUTCDate(), 27);
});

test('indic sale never invents a customer name', () => {
  for (const phrase of Object.values(SALES)) assert.equal(p(phrase).customerName, '');
});

test('marathi payment received from customer', () => {
  const r = p('सुरेशकडून १५० रुपये मिळाले');
  assert.equal(r.type, 'payment_received');
  assert.equal(r.customerName, 'सुरेश');
  assert.equal(r.amount, 150);
});

const codes = (r) => r.questions.map((q) => q.code);

test('ambiguous: shopkeeper paying vs customer paying', () => {
  const r = p('paid 500 to Ramesh');
  assert.equal(r.type, null);
  assert.deepEqual(r.questions.find((q) => q.field === 'type').options, ['expense', 'payment_received']);
});

test('ambiguous: goods given to a customer with no mention of credit or sale', () => {
  const r = p('Gave groceries worth 200 rupees to Ramesh');
  assert.equal(r.type, null);
  assert.deepEqual(r.questions.find((q) => q.field === 'type').options, ['sale', 'credit']);
});

test('ambiguous: two entries in one sentence', () => {
  const r = p('I sold rice and bought oil for 300 rupees');
  assert.equal(r.type, null);
  assert.equal(codes(r)[0], 'TYPE_AMBIGUOUS');
});

test('customer paid (no keyword) is a payment', () => {
  const r = p('Ramesh paid 200');
  assert.equal(r.type, 'payment_received');
  assert.equal(r.customerName, 'Ramesh');
});

test('quantities and months are not amounts', () => {
  assert.equal(p('I sold 2 kg rice for 100 rupees').amount, 100);
  assert.equal(p('sold goods on 12 November for 700').amount, 700);
});

test('several plausible amounts require a choice', () => {
  const r = p('sold 5 items for 500');
  assert.equal(r.amount, null);
  assert.deepEqual(r.amountCandidates, [5, 500]);
  assert.ok(codes(r).includes('AMOUNT_MULTIPLE'));
});

test('compound number words', () => {
  assert.equal(extractAmount('two thousand five hundred rupees'), 2500);
  assert.equal(extractAmount('डेढ़ सौ रुपये'), 150);
  assert.equal(extractAmount('पाँच सौ रुपये'), 500);
});

test('romanized Hinglish', () => {
  assert.equal(p('aaj maine 500 ka saman becha').type, 'sale');
  assert.equal(p('maine 300 ka saman kharida').type, 'expense');
  const r = p('Ramesh ko 200 udhaar diya');
  assert.equal(r.type, 'credit');
  assert.equal(r.customerName, 'Ramesh');
});

test('Marathi "bought" (विकत घेतले) is not mistaken for a sale', () => {
  assert.equal(p('आज मी ३०० रुपयांचा माल विकत घेतला').type, 'expense');
});

test('word-boundary matching: "current" is not "rent"', () => {
  assert.notEqual(p('current stock is 40 rupees').type, 'expense');
});

test('ambiguous "kal" asks for the date instead of guessing', () => {
  const r = p('kal 200 ka saman becha');
  assert.equal(r.date, null);
  const q = r.questions.find((x) => x.field === 'date');
  assert.equal(q.options.length, 2);
});

test('day before yesterday', () => {
  assert.equal(new Date(p('day before yesterday I sold 100 rupees of rice').date).getUTCDate(), 26);
});
