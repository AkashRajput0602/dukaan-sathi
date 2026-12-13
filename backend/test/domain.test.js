import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../src/domain/costing.js';
import { computePrice } from '../src/domain/money.js';
import { normalizeUnit, toBaseUnit } from '../src/domain/units.js';
import { findMention, matchProduct } from '../src/domain/productMatch.js';
import { expandUpcE, parseBarcode } from '../src/domain/barcode.js';
import { CATALOGUE } from '../src/domain/catalogue.js';
import { buildInsights, productPerformance, suggestReorder, summarize, trend } from '../src/domain/reports.js';
import { dateForKey, dayKey, localInstant, resolveRange } from '../src/domain/time.js';

const IN = (id, quantity, totalCost, type = 'purchase') => ({ id, type, quantity, totalCost });
const OUT = (id, quantity) => ({ id, type: 'sale', quantity: -quantity, totalCost: null });

test('costing: the worked example from the brief', () => {
  const r = replay([IN('o', 30, 1500, 'opening_stock'), IN('p', 20, 1000), OUT('s', 5)]);
  assert.equal(r.qty, 45); assert.equal(r.costs.get('s').totalCost, 250); assert.equal(r.value, 2250); assert.equal(r.costs.get('s').costStatus, 'actual');
});
test('costing: weighted average across different prices', () => {
  const r = replay([IN('a', 10, 100), IN('b', 10, 200), OUT('s', 15)]);
  assert.equal(r.costs.get('s').totalCost, 225); assert.equal(r.qty, 5); assert.equal(r.value, 75);
});
test('costing: value in always equals value out plus value left, to the paisa', () => {
  const m = [IN('a', 3, 100), OUT('s1', 1), OUT('s2', 1), IN('b', 7, 333.33), OUT('s3', 2.5), OUT('s4', 5.5)];
  const r = replay(m);
  const out = ['s1', 's2', 's3', 's4'].reduce((s, k) => s + r.costs.get(k).totalCost, 0);
  assert.equal(r.qty, 0); assert.equal(r.value, 0); assert.ok(Math.abs(out - 433.33) < 0.02, String(out));
});
test('costing: unknown cost stays unknown, mixed cost is an estimate', () => {
  const none = replay([IN('a', 10, null), OUT('s', 2)]);
  assert.equal(none.costs.get('s').totalCost, null); assert.equal(none.costs.get('s').costStatus, 'unknown');
  const mixed = replay([IN('a', 10, null), IN('b', 10, 500), OUT('s', 4)]);
  assert.equal(mixed.costs.get('s').totalCost, 200); assert.equal(mixed.costs.get('s').costStatus, 'estimated');
});
test('costing: fractional weights do not drift', () => {
  const r = replay([IN('a', 1, 10), ...Array.from({ length: 10 }, (_, i) => OUT(`s${i}`, 0.1))]);
  assert.equal(r.qty, 0); assert.equal(r.value, 0);
});
test('costing: overselling gives a negative quantity for the ledger to reject', () => {
  assert.equal(replay([IN('a', 5, 50), OUT('s', 8)]).qty, -3);
});

test('prices: total and rate are derived from each other; a conflict is reported', () => {
  assert.deepEqual(computePrice({ quantity: 20, unitPrice: 12 }), { totalAmount: 240, unitPrice: 12, basis: 'unit' });
  assert.equal(computePrice({ quantity: 20, totalAmount: 1000 }).unitPrice, 50);
  assert.equal(computePrice({ quantity: 20, unitPrice: 12, totalAmount: 250 }).mismatch, true);
});

test('units: conversions within a dimension only', () => {
  assert.equal(toBaseUnit(500, 'gram', 'kg'), 0.5); assert.equal(toBaseUnit(2, 'dozen', 'piece'), 24); assert.equal(toBaseUnit(750, 'ml', 'litre'), 0.75);
  assert.equal(toBaseUnit(1, 'packet', 'kg'), null); assert.equal(toBaseUnit(1, 'litre', 'kg'), null);
  assert.equal(toBaseUnit(2, 'box', 'packet', [{ unit: 'box', quantity: 24 }]), 48);
  assert.equal(toBaseUnit(2, 'box', 'packet'), null);
});
test('units: regional words', () => {
  for (const [w, u] of [['kilo', 'kg'], ['किलो', 'kg'], ['ಕೆಜಿ', 'kg'], ['पैकेट', 'packet'], ['darjan', 'dozen'], ['लीटर', 'litre'], ['acre', null]]) assert.equal(normalizeUnit(w), u, w);
});

const shop = ['rice', 'wheat', 'wheat_flour', 'sugar', 'lentils', 'chickpeas'].map((k) => { const c = CATALOGUE.find((x) => x.key === k); return { _id: k, name: c.name, aliases: c.aliases, catalogueKey: k }; });
const maggi = { _id: 'maggi', name: 'Maggi Masala Noodles', aliases: [] };
test('matching: regional aliases from the brief', () => {
  const want = { rice: ['Chawal', 'Tandul', 'Akki', 'चावल', 'तांदूळ', 'ಅಕ್ಕಿ'], wheat: ['Gehu', 'Godhi', 'गेहूँ', 'ಗೋಧಿ'], wheat_flour: ['Atta', 'Godhi hittu', 'आटा'], sugar: ['Cheeni', 'Sakkare', 'साखर'], lentils: ['Dal', 'Daal', 'दाल'], chickpeas: ['Chana', 'Kadale'] };
  for (const [id, names] of Object.entries(want)) for (const n of names) assert.equal(matchProduct(n, shop).product?._id, id, n);
});
test('matching: spelling variation and typos', () => {
  assert.equal(matchProduct('chaawal', shop).product._id, 'rice'); assert.equal(matchProduct('chini', shop).product._id, 'sugar');
  assert.equal(matchProduct('magi', [...shop, maggi]).product._id, 'maggi'); assert.equal(matchProduct('Maggi', [...shop, maggi]).product._id, 'maggi');
});
test('matching: wheat is never mistaken for wheat flour', () => {
  const only = shop.filter((p) => p._id === 'wheat_flour');
  const r = matchProduct('gehu', only);
  assert.equal(r.status, 'unknown'); assert.equal(r.catalogue.key, 'wheat');
  assert.equal(findMention('10 kilo gehu ka atta add karo', shop), 'gehu ka atta');
});
test('matching: several possible products are offered, never guessed', () => {
  const oils = [{ _id: 1, name: 'Fortune Sunflower Oil 1L', aliases: [] }, { _id: 2, name: 'Fortune Soya Oil 1L', aliases: [] }];
  assert.equal(matchProduct('fortune', oils).status, 'ambiguous'); assert.equal(matchProduct('fortune', oils).candidates.length, 2);
  assert.equal(matchProduct('xyzzy', oils).status, 'unknown');
});

test('barcodes: check digits, UPC normalisation and untrusted QR payloads', () => {
  assert.deepEqual(parseBarcode('4006381333931', 'EAN_13'), { code: '4006381333931', type: 'EAN_13' });
  assert.equal(parseBarcode('4006381333932', 'EAN_13').error, 'BAD_CHECK_DIGIT');
  assert.equal(parseBarcode('036000291452').code, '0036000291452');
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(parseBarcode('https://id.gs1.org/01/04006381333931/10/ABC', 'QR_CODE').code, '4006381333931');
  for (const bad of ['https://evil.example/pay?x=1', 'upi://pay?pa=x@y', 'javascript:alert(1)', 'WIFI:S:x;;']) assert.equal(parseBarcode(bad, 'QR_CODE').error, 'UNSUPPORTED_QR', bad);
  assert.equal(parseBarcode('SKU-104', 'CODE_128').code, 'SKU-104');
});

const item = (o) => ({ productId: 'r', productName: 'Rice', category: 'Grains', baseUnit: 'kg', costStatus: 'actual', ...o });
const at = (d) => new Date(`${d}T06:30:00Z`);
test('accounting: gross and net profit; purchases are not expenses', () => {
  const s = summarize([
    { type: 'purchase', amount: 1000, items: [], date: at('2026-12-10') },
    { type: 'sale', amount: 350, items: [item({ totalAmount: 350, baseQuantity: 5, cogs: 250 })], date: at('2026-12-10') },
    { type: 'expense', amount: 40, items: [], date: at('2026-12-10') },
    { type: 'sale', amount: 999, status: 'reversed', items: [], date: at('2026-12-10') },
  ]);
  assert.equal(s.revenue, 350); assert.equal(s.cogs, 250); assert.equal(s.grossProfit, 100); assert.equal(s.netProfit, 60);
  assert.equal(s.cashFlow, 350 - 1040); assert.equal(s.profitStatus, 'complete');
});
test('accounting: sales without a known cost are excluded from profit and flagged', () => {
  const s = summarize([{ type: 'sale', amount: 500, items: [] }, { type: 'sale', amount: 350, items: [item({ totalAmount: 350, baseQuantity: 5, cogs: 250 })] }]);
  assert.equal(s.revenue, 850); assert.equal(s.grossProfit, 100); assert.equal(s.uncostedRevenue, 500); assert.equal(s.profitStatus, 'incomplete');
});
test('accounting: credit sales are revenue but not cash until paid', () => {
  const s = summarize([{ type: 'credit', amount: 200, items: [] }, { type: 'payment_received', amount: 50, items: [] }]);
  assert.equal(s.revenue, 200); assert.equal(s.cashIn, 50);
});
test('reports: trend fills empty days, products rank by revenue', () => {
  const t = [{ type: 'sale', amount: 350, date: at('2026-12-10'), items: [item({ totalAmount: 350, baseQuantity: 5, cogs: 250 })] }];
  const rows = trend(t, { from: '2026-12-09', to: '2026-12-11', tz: 'Asia/Kolkata' });
  assert.deepEqual(rows.map((r) => r.revenue), [0, 350, 0]);
  assert.equal(productPerformance(t)[0].grossProfit, 100);
});
test('reorder: no suggestion without a week of history', () => {
  const p = { stock: { qty: 5 }, reorderThreshold: 10 };
  assert.equal(suggestReorder(p, { soldQty: 14, historyDays: 3 }), null);
  assert.equal(suggestReorder(p, { soldQty: 14, historyDays: 14 }).quantity, 19);
});
test('insights: no comparison is invented without an earlier week', () => {
  const base = { week: { revenue: 100 }, prevWeek: { revenue: 0 }, top: [], low: [], month: { uncostedRevenue: 0 } };
  assert.deepEqual(buildInsights({ ...base, prevWeekHasData: false }), []);
  assert.equal(buildInsights({ ...base, prevWeek: { revenue: 50 }, prevWeekHasData: true })[0].code, 'SALES_UP');
});

test('time: business days follow the shop timezone, not UTC', () => {
  assert.equal(dayKey('2026-12-12T19:00:00Z', 'Asia/Kolkata'), '2026-12-13');
  assert.equal(localInstant('2026-12-13', 'Asia/Kolkata').toISOString(), '2026-12-12T18:30:00.000Z');
  const now = new Date('2026-12-13T05:00:00Z');
  assert.equal(dateForKey('2026-12-13', 'Asia/Kolkata', now), now);
  const r = resolveRange({ range: 'week' }, 'Asia/Kolkata', now); // a Sunday
  assert.equal(r.current.from, '2026-12-07'); assert.equal(r.previous.from, '2026-11-30'); assert.equal(r.previous.to, '2026-12-06');
  const m = resolveRange({ range: 'month' }, 'Asia/Kolkata', new Date('2026-03-31T05:00:00Z'));
  assert.equal(m.previous.from, '2026-02-01'); assert.equal(m.previous.to, '2026-02-28');
});
