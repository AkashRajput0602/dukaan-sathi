import test from 'node:test';
import assert from 'node:assert/strict';
import { isNo, isYes, parseIntent } from '../src/assistant/ruleIntent.js';
import { spokenNumbers } from '../src/assistant/numbers.js';
import { validateIntent } from '../src/assistant/intentSchema.js';

const productDocs = [{ _id: 1, name: 'Maggi Masala Noodles', aliases: ['Maggi'] }, { _id: 2, name: 'Parle-G Biscuit', aliases: ['Parle G'] }];
const p = (t) => parseIntent(t, { today: '2026-12-13', productDocs, customers: ['Ramesh'] });

test('numbers: digits, words and Indian fractions', () => {
  for (const [t, want] of [['dhai hazar', [2500]], ['2 hazar 500', [2500]], ['teen sau pachas rupaye', [350]], ['dedh sau', [150]], ['sadhe teen sau', [350]], ['साढ़े तीन किलो', [3.5]], ['sawa do kilo', [2.25]], ['पच्चीस किलो', [25]], ['२० किलो ८०० रुपये', [20, 800]], ['ಇಪ್ಪತ್ತು ಕೆಜಿ', [20]], ['1,00,000', [100000]], ['twenty five kg', [25]], ['5kg 350/-', [5, 350]], ['one hundred and fifty', [150]], ['aadha kilo', [0.5]], ['20 kilo chawal add kar do', [20]], ['पाँच सौ', [500]], ['do kilo', [2]], ['dal do kilo', [2]], ['1.5 kg', [1.5]]])
    assert.deepEqual(spokenNumbers(t), want, t);
});

const cases = [
  ['20 kilo gehu kharida, 800 rupaye diye.', 'PURCHASE', { product_name: 'gehu', quantity: 20, unit: 'kg', total_amount: 800 }],
  ['50 kilo chawal aaya hai.', 'PURCHASE', { product_name: 'chawal', quantity: 50, unit: 'kg', total_amount: null }],
  ['10 kilo atta add karo.', 'PURCHASE', { product_name: 'atta', quantity: 10, unit: 'kg' }],
  ['20 kilo chawal kharida, 1000 rupaye diye', 'PURCHASE', { quantity: 20, total_amount: 1000 }],
  ['Add 20 packets at 12 rupees each.', 'PURCHASE', { quantity: 20, unit: 'packet', unit_price: 12, total_amount: null }],
  ['20 packet Maggi add karo, 12 rupaye ka ek', 'PURCHASE', { quantity: 20, unit_price: 12 }],
  ['20 kilo chawal 50 rupaye kilo kharida', 'PURCHASE', { quantity: 20, unit_price: 50 }],
  ['बीस किलो चावल खरीदा, एक हजार रुपये दिए', 'PURCHASE', { product_name: 'चावल', quantity: 20, unit: 'kg', total_amount: 1000 }],
  ['२० किलो तांदूळ घेतला, १००० रुपये दिले', 'PURCHASE', { product_name: 'तांदूळ', quantity: 20, total_amount: 1000 }],
  ['20 ಕೆಜಿ ಅಕ್ಕಿ ಖರೀದಿ ಮಾಡಿದೆ, 1000 ರೂಪಾಯಿ', 'PURCHASE', { product_name: 'ಅಕ್ಕಿ', quantity: 20, unit: 'kg', total_amount: 1000 }],
  ['5 kilo sugar becha.', 'SALE', { product_name: 'sugar', quantity: 5, unit: 'kg', total_amount: null }],
  ['5 kilo chawal 350 rupaye mein becha.', 'SALE', { product_name: 'chawal', quantity: 5, total_amount: 350 }],
  ['2 Maggi packets sold for 28 rupees.', 'SALE', { product_name: 'maggi', quantity: 2, unit: 'packet', total_amount: 28 }],
  ['५ किलो चावल ३५० रुपये में बेचा', 'SALE', { quantity: 5, total_amount: 350 }],
  ['५ किलो साखर २५० रुपयांना विकली', 'SALE', { product_name: 'साखर', quantity: 5, total_amount: 250 }],
  ['5 ಕೆಜಿ ಅಕ್ಕಿ 350 ರೂಪಾಯಿಗೆ ಮಾರಿದೆ', 'SALE', { quantity: 5, total_amount: 350 }],
  ['Ramesh ko 2 kilo cheeni 90 rupaye udhaar diya', 'SALE', { product_name: 'cheeni', payment_method: 'credit', customer_name: 'Ramesh', total_amount: 90 }],
  ['I sold groceries worth 500 rupees today.', 'SALE', { product_name: null, total_amount: 500, description: 'General sale' }],
  ['Aaj dukaan ka rent 5000 diya.', 'EXPENSE', { expense_category: 'Rent', total_amount: 5000 }],
  ['Electricity bill 1200 rupaye.', 'EXPENSE', { expense_category: 'Electricity', total_amount: 1200 }],
  ['300 rupees transportation expense.', 'EXPENSE', { expense_category: 'Transportation', total_amount: 300 }],
  ['Aaj electricity bill 500 rupaye diya.', 'EXPENSE', { expense_category: 'Electricity', total_amount: 500 }],
  ['आज बिजली का बिल ५०० रुपये दिया', 'EXPENSE', { expense_category: 'Electricity', total_amount: 500 }],
  ['ಇವತ್ತು ವಿದ್ಯುತ್ ಬಿಲ್ 500 ರೂಪಾಯಿ ಕಟ್ಟಿದೆ', 'EXPENSE', { expense_category: 'Electricity', total_amount: 500 }],
  ['Received 150 rupees from Ramesh.', 'PAYMENT_RECEIVED', { customer_name: 'Ramesh', total_amount: 150 }],
  ['Aaj kitni sale hui?', 'SALES_QUERY', { period: 'today' }], ['Kitna chawal bacha hai?', 'INVENTORY_QUERY', { product_name: 'chawal' }],
  ['How much profit did I make?', 'PROFIT_QUERY', { period: 'today' }], ['Which products need restocking?', 'LOW_STOCK_QUERY', {}], ['Aaj kitna munafa hua?', 'PROFIT_QUERY', { period: 'today' }],
  ['इस महीने कितना खर्च हुआ?', 'EXPENSE_QUERY', { period: 'month' }], ['किती तांदूळ शिल्लक आहे?', 'INVENTORY_QUERY', { product_name: 'तांदूळ' }], ['ಎಷ್ಟು ಅಕ್ಕಿ ಉಳಿದಿದೆ?', 'INVENTORY_QUERY', { product_name: 'ಅಕ್ಕಿ' }],
  ['Is hafte sabse zyada kya bika?', 'PRODUCT_PERFORMANCE_QUERY', { period: 'week' }], ['Aaj ka hisaab batao', 'DAILY_SUMMARY', { period: 'today' }], ['आज किती विक्री झाली?', 'SALES_QUERY', {}], ['ಇವತ್ತು ಎಷ್ಟು ಲಾಭ ಆಯ್ತು?', 'PROFIT_QUERY', {}],
  ['Pichli purchase 20 nahi, 25 kilo thi.', 'TRANSACTION_CORRECTION', { target_type: 'purchase', quantity: 25, unit: 'kg' }],
  ['Last purchase was 25 kg not 20', 'TRANSACTION_CORRECTION', { target_type: 'purchase', quantity: 25 }],
  ['पिछली बिक्री 350 नहीं 400 रुपये थी', 'TRANSACTION_CORRECTION', { target_type: 'sale', total_amount: 400, quantity: null }],
  ['मागची खरेदी २० नाही २५ किलो होती', 'TRANSACTION_CORRECTION', { target_type: 'purchase', quantity: 25 }],
  ['Last sale cancel karo', 'TRANSACTION_REVERSAL', { target_type: 'sale' }],
  ['2 kilo tamatar kharab ho gaya', 'STOCK_ADJUSTMENT', { adjustment_reason: 'damaged', quantity: 2, product_name: 'tamatar' }],
  ['kal 5 kilo chawal 350 rupaye mein becha', 'SALE', { transaction_date: '2026-12-12' }],
  ['mausam accha hai', 'UNKNOWN', {}],
];
for (const [t, intent, want] of cases) test(`rules: ${t}`, () => {
  const r = p(t);
  assert.equal(r.intent, intent, JSON.stringify(r));
  for (const [k, val] of Object.entries(want)) assert.equal(r.entities[k], val, `${k}: ${JSON.stringify(r.entities)}`);
});

test('yes and no in four languages, never confusing a new sentence for an answer', () => {
  for (const t of ['haan', 'Yes', 'haan save karo', 'हाँ', 'जी हां', 'ठीक है', 'होय', 'ಹೌದು', 'ok', 'kar do', 'theek hai', 'ಸರಿ']) assert.ok(isYes(t), t);
  for (const t of ['nahi', 'no', 'cancel karo', 'नहीं', 'नको', 'ಬೇಡ', 'rehne do', 'रद्द करो']) assert.ok(isNo(t), t);
  for (const t of ['nahi 25 kilo', '20 kilo chawal', 'do kilo', 'karo', 'haan 5 kilo', '']) { assert.ok(!isYes(t), t); assert.ok(!isNo(t), t); }
});

const ai = (entities, intent = 'PURCHASE') => ({ intent, language: 'hi', confidence: 0.9, entities });
test('AI answers: invented numbers are dropped, spoken ones kept, bad shapes rejected', () => {
  const r = validateIntent(ai({ product_name: 'Rice', quantity: 20, unit: 'kg', unit_price: 50, total_amount: 1000 }), '20 kilo chawal kharida 1000 rupaye diye');
  assert.equal(r.entities.quantity, 20); assert.equal(r.entities.total_amount, 1000); assert.equal(r.entities.unit_price, null);
  const odd = validateIntent(ai({ quantity: 20, unit: 'kilo', transaction_date: '2026-02-31', payment_method: 'gold' }), 'bees kilo').entities;
  assert.equal(odd.unit, 'kg'); assert.equal(odd.payment_method, null); assert.equal(odd.transaction_date, null);
  assert.throws(() => validateIntent({ intent: 'DROP_TABLE' }, 'x')); assert.throws(() => validateIntent('hello', 'x'));
});
