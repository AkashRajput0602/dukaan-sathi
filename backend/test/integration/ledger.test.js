import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { connect, countTx, disconnect, makeBusiness, stock } from './helpers.js';
import { correctEntry, recordEntry, reverseEntry } from '../../src/services/ledger.js';
import { createProduct, updateProduct } from '../../src/services/products.js';
import AuditLog from '../../src/models/AuditLog.js';
import InventoryMovement from '../../src/models/InventoryMovement.js';
import Transaction from '../../src/models/Transaction.js';

let shop, rice;
before(() => connect('ledger'));
after(disconnect);
beforeEach(async () => { shop = await makeBusiness(); rice = await createProduct(shop._id, { name: 'Rice', baseUnit: 'kg' }); });
const rec = async (input, opts) => (await recordEntry(shop, input, { force: true, ...opts })).transaction;
const line = (quantity, o = {}) => [{ productId: rice._id, quantity, unit: 'kg', ...o }];
const worked = async () => {
  await rec({ type: 'opening_stock', items: line(30, { unitPrice: 50 }) });
  const buy = await rec({ type: 'purchase', items: line(20, { totalAmount: 1000 }) });
  const sell = await rec({ type: 'sale', items: line(5, { totalAmount: 350 }) });
  return { buy, sell };
};
const code = (c) => (e) => e.code === c || assert.fail(`expected ${c}, got ${e.code}: ${e.message}`);

test('worked example: 45 kg left, revenue 350, cost 250', async () => {
  const { sell } = await worked();
  const s = await stock(rice._id);
  assert.equal(s.qty, 45); assert.equal(s.avgCost, 50); assert.equal(s.value, 2250);
  assert.equal(sell.amount, 350); assert.equal(sell.items[0].cogs, 250); assert.equal(sell.items[0].costStatus, 'actual');
});

test('overselling is refused and nothing is saved', async () => {
  await worked();
  const before = await countTx(shop._id);
  await assert.rejects(rec({ type: 'sale', items: line(46, { totalAmount: 100 }) }), (e) => code('INSUFFICIENT_STOCK')(e) && e.extra.available === 45 && e.extra.shortBy === 1);
  assert.equal(await countTx(shop._id), before); assert.equal((await stock(rice._id)).qty, 45);
  assert.equal(await InventoryMovement.countDocuments({ businessId: shop._id }), 3);
});

test('owner can sell more than recorded; the difference is a visible adjustment and stock ends at zero', async () => {
  await worked();
  await rec({ type: 'sale', items: line(50, { totalAmount: 3500 }) }, { onShortage: 'adjust' });
  assert.equal((await stock(rice._id)).qty, 0);
  const adj = await Transaction.findOne({ businessId: shop._id, type: 'adjustment' }).lean();
  assert.equal(adj.items[0].quantity, 5);
});

test('a failure in the second item rolls back the first', async () => {
  await worked();
  const dal = await createProduct(shop._id, { name: 'Lentils', baseUnit: 'kg' });
  await assert.rejects(rec({ type: 'sale', items: [...line(1, { totalAmount: 70 }), { productId: dal._id, quantity: 1, unit: 'kg', totalAmount: 10 }] }), code('INSUFFICIENT_STOCK'));
  assert.equal((await stock(rice._id)).qty, 45);
});

test('the same idempotency key saves once, even when sent at the same time', async () => {
  const input = { type: 'purchase', items: line(10, { totalAmount: 500 }), idempotencyKey: 'abc' };
  const r = await Promise.all(Array.from({ length: 5 }, () => recordEntry(shop, input)));
  assert.equal(new Set(r.map((x) => String(x.transaction._id))).size, 1);
  assert.equal(r.filter((x) => !x.duplicate).length, 1);
  assert.equal((await stock(rice._id)).qty, 10);
});

test('an identical entry within a minute is flagged and can be forced', async () => {
  const input = { type: 'purchase', items: line(10, { totalAmount: 500 }) };
  await recordEntry(shop, input);
  await assert.rejects(recordEntry(shop, input), code('POSSIBLE_DUPLICATE'));
  await recordEntry(shop, input, { force: true });
  assert.equal((await stock(rice._id)).qty, 20);
});

test('two sales racing for the last stock: exactly one wins', async () => {
  await rec({ type: 'purchase', items: line(10, { totalAmount: 500 }) });
  const r = await Promise.allSettled([rec({ type: 'sale', items: line(8, { totalAmount: 600 }) }), rec({ type: 'sale', items: line(7, { totalAmount: 500 }) })]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
  assert.ok((await stock(rice._id)).qty >= 0);
});

test('correction: 20 kg becomes 25 kg, total paid is kept, later cost of sales is recalculated, history stays', async () => {
  const { buy, sell } = await worked();
  const { transaction: fixed } = await correctEntry(shop, buy._id, { items: [{ quantity: 25 }] });
  const s = await stock(rice._id);
  assert.equal(s.qty, 50); assert.equal(fixed.amount, 1000); assert.equal(fixed.items[0].unitPrice, 40);
  assert.equal((await Transaction.findById(sell._id)).items[0].cogs, 227.27); // 5 × (2500 / 55)
  const old = await Transaction.findById(buy._id).lean();
  assert.equal(old.status, 'corrected'); assert.equal(String(old.correctedById), String(fixed._id)); assert.equal(old.items[0].quantity, 20);
  const log = await AuditLog.findOne({ entityId: fixed._id, operation: 'correct' }).lean();
  assert.equal(log.previousValue.items[0].quantity, 20); assert.equal(log.newValue.items[0].quantity, 25);
  await assert.rejects(correctEntry(shop, buy._id, { items: [{ quantity: 1 }] }), code('ALREADY_CHANGED'));
});

test('correction keeps the stated rate when the rate was what the owner said', async () => {
  const buy = await rec({ type: 'purchase', items: line(20, { unitPrice: 12 }) });
  const { transaction } = await correctEntry(shop, buy._id, { items: [{ quantity: 25 }] });
  assert.equal(transaction.amount, 300);
});

test('reversal restores stock, cannot run twice, and is refused once goods are sold', async () => {
  const { buy, sell } = await worked();
  await reverseEntry(shop, sell._id);
  assert.equal((await stock(rice._id)).qty, 50);
  await assert.rejects(reverseEntry(shop, sell._id), code('ALREADY_CHANGED'));
  await rec({ type: 'sale', items: line(40, { totalAmount: 2800 }) });
  await assert.rejects(reverseEntry(shop, buy._id), code('INSUFFICIENT_STOCK'));
  assert.equal((await stock(rice._id)).qty, 10);
  assert.equal((await Transaction.findById(buy._id)).status, 'confirmed');
});

test('two simultaneous corrections: only one is applied', async () => {
  const { buy } = await worked();
  const r = await Promise.allSettled([correctEntry(shop, buy._id, { items: [{ quantity: 25 }] }), correctEntry(shop, buy._id, { items: [{ quantity: 30 }] })]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(await countTx(shop._id, { type: 'purchase', status: 'confirmed' }), 1);
});

test('adjustment, stock count, damaged and expired all use the same engine', async () => {
  await worked();
  await rec({ type: 'damaged', items: line(2) });
  assert.equal((await stock(rice._id)).qty, 43);
  const c = await rec({ type: 'adjustment', items: [{ productId: rice._id, countedQuantity: 40, unit: 'kg' }] });
  assert.equal((await stock(rice._id)).qty, 40); assert.equal(c.items[0].quantity, -3);
  await rec({ type: 'adjustment', items: line(5) });
  const s = await stock(rice._id); assert.equal(s.qty, 45); assert.equal(s.value, 2250);
});

test('units convert; undefined pack sizes are refused until the owner defines them', async () => {
  await rec({ type: 'purchase', items: [{ productId: rice._id, quantity: 500, unit: 'gram', totalAmount: 25 }] });
  assert.equal((await stock(rice._id)).qty, 0.5);
  const maggi = await createProduct(shop._id, { name: 'Maggi', baseUnit: 'packet' });
  await assert.rejects(rec({ type: 'purchase', items: [{ productId: maggi._id, quantity: 2, unit: 'box', totalAmount: 576 }] }), code('UNIT_MISMATCH'));
  await updateProduct(shop._id, maggi._id, { packaging: [{ unit: 'box', quantity: 24 }] });
  await rec({ type: 'purchase', items: [{ productId: maggi._id, quantity: 2, unit: 'box', totalAmount: 576 }] });
  const s = await stock(maggi._id); assert.equal(s.qty, 48); assert.equal(s.avgCost, 12);
});

test('one shop can never read or change another shop’s stock', async () => {
  const other = await makeBusiness();
  const { buy } = await worked();
  await assert.rejects(recordEntry(other, { type: 'purchase', items: line(1, { totalAmount: 1 }) }), code('PRODUCT_NOT_FOUND'));
  await assert.rejects(reverseEntry(other, buy._id), code('NOT_FOUND'));
});

test('invalid quantities, prices and dates are rejected', async () => {
  for (const [input, c] of [
    [{ type: 'purchase', items: line(-5, { totalAmount: 5 }) }, 'QUANTITY_INVALID'], [{ type: 'purchase', items: line(NaN) }, 'QUANTITY_INVALID'],
    [{ type: 'sale', items: line(1) }, 'PRICE_REQUIRED'], [{ type: 'expense', amount: 0 }, 'AMOUNT_INVALID'], [{ type: 'purchase' }, 'ITEMS_REQUIRED'],
    [{ type: 'expense', amount: 5, date: '2999-01-01' }, 'DATE_FUTURE'], [{ type: 'purchase', items: line(1, { unit: 'acre' }) }, 'UNIT_INVALID'],
    [{ type: 'purchase', items: line(20, { unitPrice: 12, totalAmount: 100 }) }, 'PRICE_MISMATCH'],
  ]) await assert.rejects(rec(input), code(c));
});
