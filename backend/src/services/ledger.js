import Transaction, { EXPENSE_CATEGORIES, PAYMENT_METHODS, STOCK_IN, TYPES } from '../models/Transaction.js';
import InventoryMovement from '../models/InventoryMovement.js';
import AuditLog from '../models/AuditLog.js';
import Customer, { normalizeName } from '../models/Customer.js';
import { Product } from '../models/Product.js';
import { atomically } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { computePrice, round2, round3 } from '../domain/money.js';
import { normalizeUnit, toBaseUnit, UNITS } from '../domain/units.js';
import { replay } from '../domain/costing.js';
import { createProductIn } from './products.js';

/**
 * The only module that changes stock. Voice, barcode, manual and CSV entry all end up here.
 * Every public function runs in one MongoDB transaction: the entry, its movements, the stock figures and the
 * audit record are saved together or not at all.
 */

const fail = (status, code, message, extra) => { throw new HttpError(status, code, message, extra); };
const num = (v) => (v === '' || v == null ? null : Number(typeof v === 'string' ? v.replace(/,/g, '') : v));
const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const MAX_AMOUNT = 10000000;

function checkDate(value, now) {
  const date = value ? new Date(value) : now;
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 2000) fail(400, 'DATE_INVALID', 'Date is not valid.');
  if (date.getTime() > now.getTime() + 60000) fail(400, 'DATE_FUTURE', 'Date cannot be in the future.');
  return date;
}
function checkAmount(v, { required = true, allowZero = false } = {}) {
  const n = num(v);
  if (n == null) { if (required) fail(400, 'AMOUNT_REQUIRED', 'Please enter the amount.'); return null; }
  if (!Number.isFinite(n) || n < 0 || (n === 0 && !allowZero)) fail(400, 'AMOUNT_INVALID', 'Amount must be greater than zero.');
  if (n > MAX_AMOUNT) fail(400, 'AMOUNT_TOO_LARGE', 'Amount is unusually large (over ₹1 crore). Please check it.');
  return n;
}

function normalizeItem(type, i) {
  const quantity = num(i.quantity);
  const counted = num(i.countedQuantity);
  if (counted != null) {
    if (type !== 'adjustment' || !Number.isFinite(counted) || counted < 0) fail(400, 'QUANTITY_INVALID', 'Counted stock must be zero or more.');
  } else if (quantity == null || !Number.isFinite(quantity) || quantity === 0 || (quantity < 0 && type !== 'adjustment')) {
    fail(400, 'QUANTITY_INVALID', 'Quantity must be greater than zero.');
  }
  if (Math.abs(counted ?? quantity) > 1000000) fail(400, 'QUANTITY_TOO_LARGE', 'Quantity is unusually large. Please check it.');
  const unit = i.unit ? (UNITS[i.unit] ? i.unit : normalizeUnit(i.unit)) : null;
  if (i.unit && !unit) fail(400, 'UNIT_INVALID', `"${text(i.unit, 20)}" is not a supported unit.`);
  if (!i.productId && !i.newProduct) fail(400, 'PRODUCT_REQUIRED', 'Choose a product.');
  const unitPrice = checkAmount(i.unitPrice, { required: false, allowZero: true });
  const totalAmount = checkAmount(i.totalAmount, { required: false, allowZero: true });
  if (['sale', 'credit'].includes(type) && unitPrice == null && totalAmount == null) fail(400, 'PRICE_REQUIRED', 'Please enter the selling price.');
  return { productId: i.productId ? String(i.productId) : null, newProduct: i.newProduct ?? null, quantity, countedQuantity: counted, unit, unitPrice, totalAmount };
}

/** Validates everything that does not need the database. */
export function normalizeEntry(input, now = new Date()) {
  const b = input ?? {};
  if (!TYPES.includes(b.type)) fail(400, 'INVALID_TYPE', 'Unknown entry type.');
  const hasItems = Array.isArray(b.items) && b.items.length > 0;
  const moneyOnly = ['expense', 'payment_received'].includes(b.type);
  if (!hasItems && !moneyOnly && !['sale', 'credit'].includes(b.type)) fail(400, 'ITEMS_REQUIRED', 'Choose a product.');
  if (hasItems && moneyOnly) fail(400, 'ITEMS_NOT_ALLOWED', 'This entry type has no products.');
  if (hasItems && b.items.length > 50) fail(400, 'TOO_MANY_ITEMS', 'At most 50 products per entry.');
  const customerName = text(b.customerName, 80);
  if (['credit', 'payment_received'].includes(b.type) && !customerName) fail(400, 'CUSTOMER_REQUIRED', 'Please enter the customer name for credit and payment entries.');
  return {
    type: b.type,
    items: hasItems ? b.items.map((i) => normalizeItem(b.type, i ?? {})) : [],
    amount: hasItems ? null : checkAmount(b.amount),
    description: text(b.description, 300),
    expenseCategory: b.type === 'expense' ? (EXPENSE_CATEGORIES.includes(b.expenseCategory) ? b.expenseCategory : 'Other') : null,
    supplier: b.type === 'purchase' ? text(b.supplier, 80) : '',
    paymentMethod: b.type === 'credit' ? 'credit' : PAYMENT_METHODS.includes(b.paymentMethod) ? b.paymentMethod : null,
    customerName: ['sale', 'credit', 'payment_received'].includes(b.type) ? customerName : '',
    date: checkDate(b.date, now),
    language: text(b.language || 'en', 10),
    source: ['voice', 'typed', 'scan', 'manual', 'demo'].includes(b.source) ? b.source : 'manual',
    idempotencyKey: b.idempotencyKey ? String(b.idempotencyKey).slice(0, 100) : undefined,
  };
}

const locked = new WeakMap(); // session -> product ids already locked in this attempt
/** Bumping stockVersion makes two writers of the same product conflict, so one of them is retried on fresh data. */
async function lockProduct(businessId, productId, session) {
  const set = locked.get(session) ?? new Set();
  const p = set.has(String(productId))
    ? await Product.findOne({ _id: productId, businessId }).session(session)
    : await Product.findOneAndUpdate({ _id: productId, businessId }, { $inc: { stockVersion: 1 } }, { new: true, session });
  if (!p) fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  locked.set(session, set.add(String(productId)));
  return p;
}

const audit = (businessId, entityType, entityId, operation, previousValue, newValue, session) =>
  AuditLog.create([{ businessId, entityType, entityId, operation, previousValue, newValue }], { session });

/** Recomputes a product's stock and the cost of every outgoing item from its movements. */
async function reproject(businessId, productId, session) {
  const rows = await InventoryMovement.find({ businessId, productId, voided: false }).sort({ date: 1, orderSeq: 1, _id: 1 }).session(session).lean();
  rows.sort((a, b) => Number(b.movementType === 'opening_stock') - Number(a.movementType === 'opening_stock')); // opening stock always comes first
  // Only the price paid for incoming goods is an input; every other cost on a row was derived earlier and is recomputed.
  const r = replay(rows.map((m) => ({ id: String(m._id), type: m.movementType, quantity: m.quantity, totalCost: STOCK_IN.includes(m.movementType) ? m.totalCost : null })));
  const recosted = [];
  for (const m of rows) {
    const c = r.costs.get(String(m._id));
    if (m.totalCost !== c.totalCost || m.unitCost !== c.unitCost) await InventoryMovement.updateOne({ _id: m._id }, { totalCost: c.totalCost, unitCost: c.unitCost }, { session });
    if (m.quantity >= 0) continue;
    const tx = await Transaction.findOne({ _id: m.transactionId }).session(session);
    const item = tx.items[m.itemIndex];
    if (item.cogs === c.totalCost && item.costStatus === c.costStatus) continue;
    if (item.cogs != null && item.cogs !== c.totalCost) recosted.push({ transactionId: tx._id, from: item.cogs, to: c.totalCost });
    Object.assign(item, { cogs: c.totalCost, unitCost: c.unitCost, costStatus: c.costStatus });
    await tx.save({ session });
  }
  await Product.updateOne({ _id: productId }, { stock: { qty: r.qty, value: r.value, knownQty: r.knownQty, avgCost: r.avgCost } }, { session });
  if (recosted.length) await audit(businessId, 'Product', productId, 'recost', null, recosted, session);
  return r;
}

const snapshot = (t) => ({
  type: t.type, amount: t.amount, date: t.date, status: t.status, description: t.description, expenseCategory: t.expenseCategory, customerName: t.customerName,
  items: t.items.map((i) => ({ productId: i.productId, productName: i.productName, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, totalAmount: i.totalAmount })),
});

async function resolveCustomer(businessId, name, session) {
  const nameKey = normalizeName(name);
  return nameKey ? Customer.findOneAndUpdate({ businessId, nameKey }, { $setOnInsert: { name: name.trim() } }, { upsert: true, new: true, session }) : null;
}

export async function balanceOf(businessId, customerId, session = null) {
  const rows = await Transaction.find({ businessId, customerId, status: 'confirmed', type: { $in: ['credit', 'payment_received'] } }).select('type amount').session(session).lean();
  return round2(rows.reduce((s, t) => s + (t.type === 'credit' ? t.amount : -t.amount), 0));
}

/** Turns validated items into stored items with base quantities and prices. */
async function buildItems(business, entry, session) {
  const out = [];
  for (const i of entry.items) {
    const created = i.newProduct ? await createProductIn(business._id, i.newProduct, session, { reuse: true }) : null;
    const p = await lockProduct(business._id, created?._id ?? i.productId, session);
    const unit = i.unit ?? p.baseUnit;
    const raw = i.countedQuantity ?? i.quantity;
    const converted = toBaseUnit(raw, unit, p.baseUnit, p.packaging);
    if (converted == null) {
      fail(422, 'UNIT_MISMATCH', `${p.name} is counted in ${p.baseUnit}. Give the quantity in ${p.baseUnit}, or set how many ${p.baseUnit} one ${unit} holds.`, { baseUnit: p.baseUnit, unit, productName: p.name });
    }
    const byCount = i.countedQuantity != null;
    const baseQuantity = byCount ? round3(converted - p.stock.qty) : converted;
    if (baseQuantity === 0) fail(409, 'NO_CHANGE', byCount ? `${p.name} stock already matches this count.` : 'This quantity is too small to record.');
    const quantity = byCount ? baseQuantity : raw;
    const price = computePrice({ quantity: Math.abs(quantity), unitPrice: i.unitPrice, totalAmount: i.totalAmount });
    if (price.mismatch) fail(400, 'PRICE_MISMATCH', `Quantity × rate is ₹${price.expected}, which does not match the total given.`, { expected: price.expected });
    out.push({
      product: p,
      item: { productId: p._id, productName: p.name, category: p.category, quantity, unit: byCount ? p.baseUnit : unit, baseQuantity, baseUnit: p.baseUnit, unitPrice: price.unitPrice, totalAmount: price.totalAmount, priceBasis: price.basis },
    });
  }
  return out;
}

const signOf = (type) => (STOCK_IN.includes(type) || type === 'adjustment' ? 1 : -1);

async function write(business, entry, session, meta = {}) {
  const built = await buildItems(business, entry, session);
  const customer = entry.customerName ? await resolveCustomer(business._id, entry.customerName, session) : null;
  const priced = built.filter((b) => b.item.totalAmount != null);
  const amount = !built.length ? round2(entry.amount) : priced.length === built.length ? round2(priced.reduce((s, b) => s + b.item.totalAmount, 0)) : null;
  const orderSeq = meta.orderSeq ?? new Date();
  const [tx] = await Transaction.create([{
    ...entry, businessId: business._id, amount, items: built.map((b) => b.item), customerId: customer?._id ?? null, customerName: customer?.name ?? '',
    orderSeq, correctsId: meta.correctsId ?? null, isDemo: meta.isDemo ?? false,
  }], { session });
  if (built.length) {
    await InventoryMovement.create(built.map((b, itemIndex) => ({
      businessId: business._id, productId: b.product._id, transactionId: tx._id, itemIndex, movementType: entry.type,
      quantity: round3(signOf(entry.type) * b.item.baseQuantity), totalCost: STOCK_IN.includes(entry.type) ? b.item.totalAmount : null, date: entry.date, orderSeq,
    })), { session, ordered: true });
  }
  return { tx, productIds: built.map((b) => b.product._id) };
}

/** Voids a transaction's movements by adding opposite rows. History stays readable; replay ignores the pair. */
async function voidMovements(businessId, transactionId, session) {
  const rows = await InventoryMovement.find({ businessId, transactionId, voided: false }).session(session).lean();
  if (!rows.length) return [];
  for (const id of new Set(rows.map((r) => String(r.productId)))) await lockProduct(businessId, id, session);
  await InventoryMovement.updateMany({ _id: { $in: rows.map((r) => r._id) } }, { voided: true }, { session });
  await InventoryMovement.create(rows.map(({ _id, createdAt, updatedAt, __v, ...r }) => ({ ...r, movementType: 'reversal', quantity: -r.quantity, voided: true, reversesId: _id })), { session, ordered: true });
  return rows.map((r) => r.productId);
}

/** Recomputes stock for every touched product and aborts the whole operation if any would end below zero. */
async function settle(business, productIds, session, message) {
  for (const id of new Set(productIds.map(String))) {
    const before = await Product.findOne({ _id: id, businessId: business._id }).session(session).lean();
    const r = await reproject(business._id, id, session);
    if (r.qty < 0) {
      fail(409, 'INSUFFICIENT_STOCK', message(before), { productId: id, productName: before.name, available: before.stock.qty, shortBy: -r.qty, unit: before.baseUnit });
    }
  }
}

/** Same type, product, quantity and price (or same amount and party) saved in the last minute. */
function duplicateFilter(entry) {
  if (!entry.items.length) return { amount: round2(entry.amount), customerName: entry.customerName, expenseCategory: entry.expenseCategory };
  const [i] = entry.items;
  if (entry.items.length > 1 || !i.productId || i.countedQuantity != null) return null;
  const f = { 'items.0.productId': i.productId, 'items.0.quantity': i.quantity };
  if (i.totalAmount != null) f['items.0.totalAmount'] = i.totalAmount;
  else if (i.unitPrice != null) f['items.0.unitPrice'] = i.unitPrice;
  return f;
}

async function guardDuplicates(business, entry, session) {
  const filter = duplicateFilter(entry);
  const recent = filter && await Transaction.findOne({ businessId: business._id, type: entry.type, status: 'confirmed', isDemo: { $ne: true }, createdAt: { $gte: new Date(Date.now() - 60000) }, ...filter }).session(session).lean();
  if (recent) fail(409, 'POSSIBLE_DUPLICATE', 'An identical entry was saved less than a minute ago. Save anyway?', { existingId: recent._id });
  if (entry.type !== 'payment_received') return;
  const c = await Customer.findOne({ businessId: business._id, nameKey: normalizeName(entry.customerName) }).session(session);
  const owed = c ? await balanceOf(business._id, c._id, session) : 0;
  if (entry.amount > owed) {
    fail(409, 'OVERPAYMENT', owed > 0 ? `${c.name} owes ₹${owed}, but this payment is ₹${entry.amount}. Save anyway?` : `${entry.customerName} has no outstanding credit. Save this payment anyway?`, { owed });
  }
}

/** The owner says the goods were there: record the missing quantity as a visible stock adjustment. */
async function coverShortage(business, entry, session) {
  for (const i of entry.items) {
    if (!i.productId) continue;
    const p = await lockProduct(business._id, i.productId, session);
    const q = toBaseUnit(i.quantity, i.unit ?? p.baseUnit, p.baseUnit, p.packaging);
    if (q == null || q <= p.stock.qty) continue;
    const found = normalizeEntry({ type: 'adjustment', items: [{ productId: i.productId, quantity: round3(q - p.stock.qty), unit: p.baseUnit }], description: 'Stock count corrected before sale', date: entry.date, source: entry.source });
    const w = await write(business, found, session, { orderSeq: new Date(Date.now() - 1) });
    await audit(business._id, 'Transaction', w.tx._id, 'create', null, snapshot(w.tx), session);
  }
}

const reload = (id) => Transaction.findById(id).lean();

/**
 * Records one entry.
 * onShortage: 'reject' (default) returns INSUFFICIENT_STOCK; 'adjust' first records the missing quantity as a stock
 * adjustment. Stock never goes negative.
 */
export async function recordEntry(business, input, { force = false, onShortage = 'reject', isDemo = false } = {}) {
  const entry = normalizeEntry(input);
  const existing = async () => (entry.idempotencyKey ? Transaction.findOne({ businessId: business._id, idempotencyKey: entry.idempotencyKey }).lean() : null);
  const dup = await existing();
  if (dup) return { transaction: dup, duplicate: true };
  try {
    const id = await atomically(async (session) => {
      locked.delete(session);
      if (!force && !isDemo) await guardDuplicates(business, entry, session);
      if (onShortage === 'adjust' && signOf(entry.type) < 0) await coverShortage(business, entry, session);
      const { tx, productIds } = await write(business, entry, session, { isDemo });
      await settle(business, productIds, session, (p) => `Only ${p.stock.qty} ${p.baseUnit} of ${p.name} in stock.`);
      await audit(business._id, 'Transaction', tx._id, 'create', null, snapshot(tx), session);
      return tx._id;
    });
    return { transaction: await reload(id), duplicate: false };
  } catch (err) {
    const saved = await existing(); // a parallel request with the same key may have finished first
    if (saved) return { transaction: saved, duplicate: true };
    throw err;
  }
}

async function loadActive(business, id, session) {
  // Writing first makes two simultaneous corrections conflict, so only one of them can succeed.
  const tx = await Transaction.findOneAndUpdate({ _id: id, businessId: business._id }, { $inc: { __v: 1 } }, { new: true, session });
  if (!tx) fail(404, 'NOT_FOUND', 'Transaction not found.');
  if (tx.status !== 'confirmed') fail(409, 'ALREADY_CHANGED', tx.status === 'reversed' ? 'This entry was already cancelled.' : 'This entry was already corrected. Open the latest version.');
  return tx;
}

/** Merges a patch into an entry. A changed quantity keeps whichever price the owner originally stated (rate or total). */
export function applyPatch(tx, patch) {
  const base = { type: tx.type, amount: tx.amount, description: tx.description, expenseCategory: tx.expenseCategory, supplier: tx.supplier, paymentMethod: tx.paymentMethod, customerName: tx.customerName, date: tx.date, language: tx.language, source: tx.source };
  const merged = { ...base, ...Object.fromEntries(Object.entries(patch ?? {}).filter(([k, v]) => k in base && v !== undefined)) };
  if (tx.items.length) {
    merged.items = tx.items.map((i, n) => {
      const p = patch?.items?.[n] ?? {};
      const priceGiven = p.unitPrice != null || p.totalAmount != null;
      return {
        productId: p.productId ?? i.productId, quantity: p.quantity ?? i.quantity, unit: p.unit ?? i.unit,
        unitPrice: priceGiven ? p.unitPrice : i.priceBasis === 'unit' ? i.unitPrice : null,
        totalAmount: priceGiven ? p.totalAmount : i.priceBasis === 'total' ? i.totalAmount : null,
      };
    });
  }
  return merged;
}

/** Corrects an entry by voiding it and adding a linked replacement in the same place in history. */
export async function correctEntry(business, id, patch, { idempotencyKey } = {}) {
  if (idempotencyKey) {
    const done = await Transaction.findOne({ businessId: business._id, idempotencyKey }).lean();
    if (done) return { transaction: done, duplicate: true };
  }
  const newId = await atomically(async (session) => {
    locked.delete(session);
    const old = await loadActive(business, id, session);
    const entry = { ...normalizeEntry(applyPatch(old.toObject(), patch)), idempotencyKey };
    const before = snapshot(old);
    const touched = await voidMovements(business._id, old._id, session);
    const { tx, productIds } = await write(business, entry, session, { orderSeq: old.orderSeq, correctsId: old._id, isDemo: old.isDemo });
    await Transaction.updateOne({ _id: old._id }, { status: 'corrected', correctedById: tx._id }, { session });
    await settle(business, [...touched, ...productIds], session, (p) => `This correction would leave ${p.name} below zero, because some of it has already been sold.`);
    await audit(business._id, 'Transaction', tx._id, 'correct', before, snapshot(tx), session);
    return tx._id;
  });
  return { transaction: await reload(newId), previousId: id, duplicate: false };
}

/** Cancels an entry. Reversing twice is refused, so a retry cannot undo anything twice. */
export async function reverseEntry(business, id) {
  await atomically(async (session) => {
    locked.delete(session);
    const old = await loadActive(business, id, session);
    const touched = await voidMovements(business._id, old._id, session);
    await Transaction.updateOne({ _id: old._id }, { status: 'reversed' }, { session });
    await settle(business, touched, session, (p) => `This entry cannot be cancelled: some of the ${p.name} from it has already been sold.`);
    await audit(business._id, 'Transaction', old._id, 'reverse', snapshot(old), { ...snapshot(old), status: 'reversed' }, session);
  });
  return { transaction: await reload(id) };
}
