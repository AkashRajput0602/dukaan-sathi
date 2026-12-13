import { randomUUID } from 'node:crypto';
import ConversationSession from '../models/ConversationSession.js';
import Customer from '../models/Customer.js';
import Transaction from '../models/Transaction.js';
import { Product } from '../models/Product.js';
import { HttpError } from '../middleware/errorHandler.js';
import { correctEntry, recordEntry, reverseEntry } from '../services/ledger.js';
import { createProduct } from '../services/products.js';
import { lowStock, periodReport, stockView, valuation } from '../services/reports.js';
import { computePrice, round2, round3 } from '../domain/money.js';
import { normalizeUnit, toBaseUnit } from '../domain/units.js';
import { matchProduct } from '../domain/productMatch.js';
import { stockStatus } from '../domain/reports.js';
import { dateForKey, dayKey } from '../domain/time.js';
import { canTranslate, localizeReply, understand } from '../providers/index.js';
import { readValues, spokenNumbers } from './numbers.js';
import { isDontKnow, isNo, agreesToChange, isHadMore, isJustThat, isYes } from './ruleIntent.js';
import { fmt, forSpeech, hasTemplates, label, say } from './replies.js';
import { askedLanguage, spokenLanguage } from './spokenLanguage.js';

/**
 * Conversation engine. An AI provider only says what was asked; this module resolves the product, asks for what is
 * missing, checks stock, computes the totals and waits for a clear yes before the ledger saves anything.
 */

const PENDING_MS = 5 * 60000; // an unanswered question is forgotten after this
const SESSION_MS = 60 * 60000;
const STOCK_KINDS = new Set(['purchase', 'sale', 'credit', 'damaged', 'expired', 'adjustment', 'opening_stock']);
const SELLS = new Set(['sale', 'credit']);
const REMOVES = new Set(['sale', 'credit', 'damaged', 'expired']);
const NEW_UNIT = { gram: 'kg', ml: 'litre', dozen: 'piece' };

export async function loadSession(business, sessionId, language) {
  let s = /^[a-f0-9]{24}$/.test(String(sessionId)) ? await ConversationSession.findOne({ _id: sessionId, businessId: business._id }) : null;
  if (!s) s = new ConversationSession({ businessId: business._id });
  const chosen = language || business.language;
  if (s.chosenLanguage !== chosen) { s.chosenLanguage = chosen; s.language = chosen; } // otherwise keep following what the owner speaks
  if (s.pending && s.pendingExpiresAt < new Date()) { s.pending = null; s.state = 'idle'; s.activeProductId = null; }
  return s;
}

const productView = (p) => ({ _id: p._id ? String(p._id) : null, name: p.name, baseUnit: p.baseUnit, catalogueKey: p.catalogueKey ?? null, packaging: p.packaging ?? [], sellingPrice: p.sellingPrice ?? null, stock: p.stock ? { qty: p.stock.qty, avgCost: p.stock.avgCost } : null });
const ask = (op, field, code, data = {}, options = []) => { op.awaiting = field; op.options = options; return { state: 'awaiting_clarification', code, data }; };
const ready = (op, code, data) => { op.awaiting = null; op.options = []; return { state: 'awaiting_confirmation', code, data }; };

/* ------------------------------ building the operation ------------------------------ */

function resolveProduct(op, ctx) {
  if (op.product || op.noProduct) return null;
  const f = fmt(ctx.lang);
  if (!op.spoken) {
    if (ctx.active) { op.product = productView(ctx.active); return null; }
    if (SELLS.has(op.kind) && op.quantity == null && (op.totalAmount ?? op.unitPrice) != null) {
      if (op.general) { op.noProduct = true; return null; }
      return ask(op, 'product', 'ASK_PRODUCT', {}, [{ id: 'no_product', label: label('no_product', {}, ctx.lang) }]);
    }
    return ask(op, 'product', 'ASK_PRODUCT');
  }
  const m = matchProduct(op.spoken, ctx.products);
  if (m.status === 'matched' && op.kind !== 'product_create') { op.product = productView(m.product); return null; }
  const canCreate = ['purchase', 'opening_stock', 'product_create'].includes(op.kind);
  const name = m.catalogue?.name ?? op.spoken.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase());
  const create = () => {
    const unit = op.unit ? NEW_UNIT[op.unit] ?? op.unit : m.catalogue?.baseUnit ?? null;
    op.product = { name, baseUnit: unit, catalogueKey: m.catalogue?.key ?? null, packaging: [], sellingPrice: null, stock: { qty: 0, avgCost: null }, isNew: true };
  };
  if (m.status === 'matched' || m.status === 'ambiguous') {
    const list = m.status === 'matched' ? [m.product] : m.candidates;
    const options = list.map((p) => ({ id: String(p._id), label: f.name(p) === p.name ? p.name : `${f.name(p)} (${p.name})` }));
    if (canCreate) options.push({ id: 'new_product', label: label('new_product', { name }, ctx.lang) });
    op.newName = name; op.newKey = m.catalogue?.key ?? null;
    return ask(op, 'product', 'CHOOSE_PRODUCT', { names: options.map((o) => o.label) }, options);
  }
  if (canCreate) { create(); return null; }
  const spoken = op.spoken; op.spoken = null;
  return ask(op, 'product', 'NOT_FOUND', { spoken });
}

/** Moves the operation forward one step: either the next question, or a confirmation with computed figures. */
function advance(op, ctx) {
  if (op.kind === 'expense') {
    if (op.totalAmount == null) return ask(op, 'amount', 'ASK_AMOUNT');
    return ready(op, 'CONFIRM_EXPENSE', op);
  }
  if (op.kind === 'payment_received') {
    if (op.totalAmount == null) return ask(op, 'amount', 'ASK_AMOUNT');
    if (!op.customerName) return ask(op, 'customer', 'ASK_CUSTOMER', {}, ctx.customers.slice(0, 5).map((c) => ({ id: `c:${c}`, label: c })));
    return ready(op, 'CONFIRM_PAYMENT', op);
  }
  if (op.kind === 'correction' || op.kind === 'reversal') return ready(op, op.kind === 'correction' ? 'CONFIRM_CORRECTION' : 'CONFIRM_REVERSAL', op.change);

  const q = resolveProduct(op, ctx);
  if (q) return q;
  if (op.kind === 'credit' && !op.customerName) return ask(op, 'customer', 'ASK_CUSTOMER', {}, ctx.customers.slice(0, 5).map((c) => ({ id: `c:${c}`, label: c })));
  if (op.noProduct) return ready(op, 'CONFIRM_GENERAL_SALE', { totalAmount: op.totalAmount ?? op.unitPrice });
  const p = op.product;
  const data = () => ({ product: p, quantity: op.quantity, unit: op.unit });
  if (!p.baseUnit) return ask(op, 'unit', 'ASK_UNIT', data(), ['kg', 'litre', 'packet', 'piece'].map((u) => ({ id: `u:${u}`, label: fmt(ctx.lang).unit(u) })));
  if (op.kind === 'product_create') return ready(op, 'CONFIRM_CREATE', data());
  if (op.quantity == null) return ask(op, 'quantity', 'ASK_QUANTITY', data());
  op.unit ??= p.baseUnit;
  const base = toBaseUnit(op.quantity, op.unit, p.baseUnit, p.packaging);
  if (base == null) { op.quantity = null; op.unit = null; return ask(op, 'quantity', 'UNIT_MISMATCH', data()); }
  op.baseQuantity = base;

  if (SELLS.has(op.kind) || op.kind === 'purchase') {
    if (op.unitPrice == null && op.totalAmount == null && !op.costUnknown) {
      if (SELLS.has(op.kind) && p.sellingPrice != null) { op.unitPrice = round2((p.sellingPrice * base) / op.quantity); op.usedListPrice = true; }
      else return SELLS.has(op.kind) ? ask(op, 'price', 'ASK_PRICE', data()) : ask(op, 'price', 'ASK_COST', data(), [{ id: 'dont_know', label: label('dont_know', {}, ctx.lang) }]);
    }
    const price = computePrice(op);
    if (price.mismatch) {
      const d = { quantity: op.quantity, unitPrice: op.unitPrice, expected: price.expected };
      op.unitPrice = null; op.totalAmount = null; op.wantsTotal = true;
      return ask(op, 'price', 'PRICE_CONFLICT', d);
    }
    op.computedTotal = price.totalAmount; op.computedUnitPrice = price.unitPrice;
  }
  if (op.kind === 'opening_stock') op.computedTotal = op.unitPrice != null || op.totalAmount != null ? computePrice(op).totalAmount ?? null : null;
  if (REMOVES.has(op.kind) && op.onShortage !== 'adjust' && base > (p.stock?.qty ?? 0)) {
    const d = { product: p, available: p.stock?.qty ?? 0, sells: SELLS.has(op.kind) };
    const ids = [...(d.available > 0 ? ['sell_available'] : []), ...(SELLS.has(op.kind) ? ['adjust'] : []), 'cancel'];
    return ask(op, 'shortage', 'SHORTAGE', d, ids.filter((id) => id !== 'sell_available' || SELLS.has(op.kind)).map((id) => ({ id, label: label(id, d, ctx.lang) })));
  }
  const full = { ...data(), totalAmount: op.computedTotal, customerName: op.customerName, kind: op.kind };
  const code = { purchase: op.costUnknown ? 'CONFIRM_PURCHASE_UNKNOWN' : 'CONFIRM_PURCHASE', opening_stock: op.computedTotal != null ? 'CONFIRM_PURCHASE' : 'CONFIRM_PURCHASE_UNKNOWN', sale: 'CONFIRM_SALE', credit: 'CONFIRM_CREDIT', adjustment: 'CONFIRM_COUNT' }[op.kind] ?? 'CONFIRM_REMOVE';
  return ready(op, code, full);
}

const KIND_OF = { PURCHASE: () => 'purchase', SALE: (e) => (e.payment_method === 'credit' ? 'credit' : 'sale'), EXPENSE: () => 'expense', PAYMENT_RECEIVED: () => 'payment_received', PRODUCT_CREATE: () => 'product_create',
  STOCK_ADJUSTMENT: (e) => ({ damaged: 'damaged', expired: 'expired', opening: 'opening_stock' }[e.adjustment_reason] ?? 'adjustment') };

function buildOperation(intent, e) {
  return {
    id: randomUUID(), kind: KIND_OF[intent](e), spoken: e.product_name, product: null, quantity: e.quantity, unit: e.unit, unitPrice: e.unit_price, totalAmount: e.total_amount,
    customerName: e.customer_name, expenseCategory: intent === 'EXPENSE' ? e.expense_category ?? 'Other' : null, description: e.description ?? '', date: e.transaction_date,
    paymentMethod: e.payment_method, general: Boolean(e.description && !e.product_name), awaiting: null, options: [],
  };
}

const describe = (t, f) => (t.items?.length ? `${f.qty(Math.abs(t.items[0].quantity), t.items[0].unit)}${t.amount != null ? `, ${f.money(t.amount)}` : ''}` : f.money(t.amount));

/** Finds the entry the owner means: the latest of that kind, narrowed by product if one was named. */
async function buildChange(intent, e, ctx) {
  const kind = ['purchase', 'sale', 'expense'].includes(e.target_type) ? e.target_type : 'any';
  const filter = { businessId: ctx.business._id, status: 'confirmed', ...(kind === 'sale' ? { type: { $in: ['sale', 'credit'] } } : kind !== 'any' ? { type: kind } : {}) };
  const m = e.product_name ? matchProduct(e.product_name, ctx.products) : null;
  if (m?.status === 'matched') filter['items.productId'] = m.product._id;
  const target = await Transaction.findOne(filter).sort({ createdAt: -1 }).lean();
  const f = fmt(ctx.lang);
  if (!target) return { error: ['NOTHING_TO_CHANGE', { kind }] };
  const item = target.items[0];
  const product = item && ctx.products.find((p) => String(p._id) === String(item.productId));
  const change = { kind: target.type, label: item ? f.name(product ?? { name: item.productName }) : target.expenseCategory ? f.category(target.expenseCategory) : target.customerName || f.kind(target.type), before: describe(target, f) };
  const op = { id: randomUUID(), kind: intent === 'TRANSACTION_REVERSAL' ? 'reversal' : 'correction', targetId: String(target._id), change, awaiting: null, options: [] };
  if (op.kind === 'reversal') return { op };

  if (item) {
    const patch = {};
    if (e.quantity != null) { patch.quantity = e.quantity; if (e.unit) patch.unit = e.unit; }
    if (e.unit_price != null) patch.unitPrice = e.unit_price; else if (e.total_amount != null) patch.totalAmount = e.total_amount;
    if (!Object.keys(patch).length) return { error: ['NOT_UNDERSTOOD'] };
    const quantity = patch.quantity ?? item.quantity, unit = patch.unit ?? item.unit;
    const stated = patch.unitPrice != null || patch.totalAmount != null ? patch : item.priceBasis === 'unit' ? { unitPrice: item.unitPrice } : { totalAmount: item.totalAmount };
    const price = computePrice({ quantity, unitPrice: stated.unitPrice ?? null, totalAmount: stated.totalAmount ?? null });
    op.patch = { items: [patch] };
    change.after = describe({ items: [{ quantity, unit }], amount: price.totalAmount }, f);
  } else {
    const amount = e.total_amount ?? e.quantity ?? e.unit_price;
    if (amount == null) return { error: ['NOT_UNDERSTOOD'] };
    op.patch = { amount };
    change.after = f.money(amount);
  }
  return { op };
}

/* ------------------------------ answers to a question ------------------------------ */

/** Applies a short answer to the pending question. Returns false when the sentence is not an answer. */
function applyAnswer(op, text, ctx) {
  const v = readValues(text);
  const numbers = spokenNumbers(text);
  const money = v.total ?? v.unitPrice ?? v.bare[0] ?? null;
  switch (op.awaiting) {
    case 'quantity':
      if (v.quantities[0]) { op.quantity = v.quantities[0].n; op.unit = v.quantities[0].unit ?? op.product?.baseUnit ?? null; if (v.total != null) op.totalAmount = v.total; if (v.unitPrice != null) op.unitPrice = v.unitPrice; return true; }
      if (v.bare.length) { op.quantity = v.bare[0]; op.unit = op.product?.baseUnit ?? null; return true; }
      return false;
    case 'price':
      if (isDontKnow(text) && op.kind === 'purchase') { op.costUnknown = true; return true; }
      if (op.wantsTotal && numbers.length === 1) { op.totalAmount = numbers[0]; return true; }
      if (v.unitPrice != null) { op.unitPrice = v.unitPrice; return true; }
      if (money != null && !v.quantities.some((q) => q.unit)) { op.totalAmount = money; return true; }
      return false;
    case 'amount':
      if (numbers.length !== 1) return false;
      op.totalAmount = numbers[0]; return true;
    case 'unit': {
      const unit = text.toLowerCase().split(/\s+/).map(normalizeUnit).find(Boolean);
      if (!unit) return false;
      op.product.baseUnit = NEW_UNIT[unit] ?? unit; return true;
    }
    case 'customer':
      if (numbers.length || text.trim().split(/\s+/).length > 4) return false;
      op.customerName = text.trim().replace(/[.!?।]+$/, '').slice(0, 80); return true;
    case 'product': {
      const list = ctx.products.filter((p) => op.options.some((o) => o.id === String(p._id)));
      const m = matchProduct(text, list.length ? list : ctx.products);
      if (m.status === 'matched') { op.product = productView(m.product); return true; }
      if (text.trim().split(/\s+/).length > 4 || numbers.length) return false;
      op.spoken = text.trim(); return true;
    }
    default:
      return false;
  }
}

/** Before confirming, "nahi, 25 kilo" or "13 rupaye each" changes the draft instead of starting a new one. */
function applyEdit(op, text) {
  if (!STOCK_KINDS.has(op.kind) && op.kind !== 'expense') return false;
  const v = readValues(text);
  const last = v.quantities.at(-1);
  if (op.kind === 'expense') { const n = spokenNumbers(text); if (n.length !== 1) return false; op.totalAmount = n[0]; return true; }
  if (!last && v.total == null && v.unitPrice == null) return false;
  if (last) { op.quantity = last.n; if (last.unit) op.unit = last.unit; if (op.usedListPrice) { op.unitPrice = null; op.usedListPrice = false; } }
  if (v.unitPrice != null) { op.unitPrice = v.unitPrice; op.totalAmount = null; }
  if (v.total != null) { op.totalAmount = v.total; op.unitPrice = null; }
  op.costUnknown = op.costUnknown && v.total == null && v.unitPrice == null;
  return true;
}

/** "Haan" sells what is there, "zyada tha" says the book was wrong. Only a choice that was offered counts. */
function shortageAnswer(op, text) {
  const n = spokenNumbers(text);
  const id = n.length ? (n.length === 1 && n[0] === op.product.stock?.qty ? 'sell_available' : null) : isHadMore(text) ? 'adjust' : isYes(text) || isJustThat(text) ? 'sell_available' : null;
  return op.options.some((o) => o.id === id) ? id : null;
}

/** Applies a tapped option. */
function applyOption(op, id) {
  if (!op.options.some((o) => o.id === id)) throw new HttpError(409, 'OPTION_EXPIRED', 'That choice is no longer available.');
  if (id === 'no_product') op.noProduct = true;
  else if (id === 'dont_know') op.costUnknown = true;
  else if (id === 'adjust') op.onShortage = 'adjust';
  else if (id === 'sell_available') {
    op.quantity = op.product.stock.qty; op.unit = op.product.baseUnit;
    if (op.totalAmount != null) { op.totalAmount = null; op.unitPrice = null; op.usedListPrice = false; } // the stated total was for a different quantity
  } else if (id.startsWith('c:')) op.customerName = id.slice(2);
  else if (id.startsWith('u:')) op.product.baseUnit = id.slice(2);
  else return id; // a product id or 'new_product'
  return null;
}

/* ------------------------------ questions ------------------------------ */

async function answerQuery(intent, e, ctx) {
  const { business } = ctx;
  if (intent === 'INVENTORY_QUERY') {
    const spoken = e.product_name;
    if (!spoken && !ctx.active) return { code: 'STOCK_TOTAL', data: valuation(await stockView(business)) };
    const m = spoken ? matchProduct(spoken, ctx.products) : { status: 'matched', product: ctx.active };
    if (m.status === 'matched') return { code: 'STOCK', data: { product: m.product, low: stockStatus(m.product) !== 'ok' } };
    if (m.status === 'ambiguous') return { text: m.candidates.map((p) => say('STOCK', { product: p, low: false }, ctx.lang)).join(' ') };
    return { code: 'NOT_FOUND', data: { spoken } };
  }
  if (intent === 'LOW_STOCK_QUERY') {
    const items = lowStock(await stockView(business)).slice(0, 6);
    return items.length ? { code: 'LOW', data: { items } } : { code: 'LOW_NONE' };
  }
  const period = e.period ?? (intent === 'PRODUCT_PERFORMANCE_QUERY' ? 'week' : 'today');
  const r = await periodReport(business, { range: period });
  const note = r.totals.profitStatus === 'incomplete' ? say('INCOMPLETE', { amount: r.totals.uncostedRevenue }, ctx.lang) : '';
  if (intent === 'PRODUCT_PERFORMANCE_QUERY') {
    const top = r.topProducts[0];
    const known = top && ctx.products.find((p) => String(p._id) === top.productId);
    return top ? { code: 'BEST', data: { period, top: { ...top, catalogueKey: known?.catalogueKey } } } : { code: 'NO_SALES', data: { period } };
  }
  if (intent === 'SALES_QUERY' && e.product_name) {
    const m = matchProduct(e.product_name, ctx.products);
    if (m.status === 'matched') { const row = r.topProducts.find((p) => p.productId === String(m.product._id)); return { code: 'SALES_PRODUCT', data: { period, product: m.product, quantity: row?.quantity ?? 0, revenue: row?.revenue ?? 0 } }; }
  }
  if (intent === 'SALES_QUERY') return { code: 'SALES', data: { period, t: r.totals } };
  if (intent === 'EXPENSE_QUERY') return { code: 'EXPENSES', data: { period, category: e.expense_category, amount: e.expense_category ? r.expenseByCategory.find((c) => c.name === e.expense_category)?.total ?? 0 : r.totals.expenses } };
  return { text: say(intent === 'PROFIT_QUERY' ? 'PROFIT' : 'SUMMARY', { period, t: r.totals }, ctx.lang) + note };
}

/* ------------------------------ saving ------------------------------ */

function entryFrom(op, business, source) {
  const date = op.date ? dateForKey(op.date, business.timezone) : undefined;
  const shared = { type: op.kind, date, language: business.language, source, idempotencyKey: op.id, paymentMethod: op.paymentMethod, customerName: op.customerName, description: op.description };
  if (op.noProduct || op.kind === 'expense' || op.kind === 'payment_received') return { ...shared, amount: op.totalAmount ?? op.unitPrice, expenseCategory: op.expenseCategory };
  const p = op.product;
  const item = { ...(p.isNew ? { newProduct: { name: p.name, baseUnit: p.baseUnit, catalogueKey: p.catalogueKey } } : { productId: p._id }), unit: op.unit };
  if (op.kind === 'adjustment') item.countedQuantity = op.quantity;
  else Object.assign(item, { quantity: op.quantity }, op.unitPrice != null ? { unitPrice: op.unitPrice } : { totalAmount: op.totalAmount });
  return { ...shared, items: [item] };
}

async function save(op, ctx, source) {
  if (op.kind === 'product_create') {
    const p = await createProduct(ctx.business._id, { name: op.product.name, baseUnit: op.product.baseUnit, catalogueKey: op.product.catalogueKey });
    return { code: 'SAVED', result: { productId: p._id } };
  }
  if (op.kind === 'reversal') { const { transaction } = await reverseEntry(ctx.business, op.targetId); return { code: 'REVERSED', result: transaction }; }
  const { transaction: t } = op.kind === 'correction'
    ? await correctEntry(ctx.business, op.targetId, op.patch, { idempotencyKey: op.id })
    : await recordEntry(ctx.business, entryFrom(op, ctx.business, source), { force: op.force === true, onShortage: op.onShortage });
  return describeSaved(t);
}

async function describeSaved(t) {
  const i = t.items?.[0];
  if (!i) return { code: 'SAVED', result: t };
  const product = await Product.findById(i.productId).lean();
  if (SELLS.has(t.type) && i.cogs != null && i.costStatus === 'actual') return { code: 'SAVED_SALE', data: { product, stock: product.stock.qty, profit: round2(i.totalAmount - i.cogs) }, result: t };
  return { code: 'SAVED_STOCK', data: { product, stock: product.stock.qty }, result: t };
}

/* ------------------------------ public API ------------------------------ */

async function context(business, session) {
  const [products, customers] = await Promise.all([
    Product.find({ businessId: business._id, active: true }).lean(),
    Customer.find({ businessId: business._id }).sort({ updatedAt: -1 }).limit(100).select('name').lean(),
  ]);
  return {
    business, products, customers: customers.map((c) => c.name), lang: hasTemplates(session.language) ? session.language : 'en',
    active: session.activeProductId ? products.find((p) => String(p._id) === String(session.activeProductId)) ?? null : null,
  };
}

/** What the confirmation card shows. All figures were computed above, not by an AI model. */
function card(op, ctx) {
  if (!op) return null;
  const c = { operationId: op.id, kind: op.kind, date: op.date ?? dayKey(new Date(), ctx.business.timezone), awaiting: op.awaiting };
  if (op.change) return { ...c, targetKind: op.change.kind, label: op.change.label, before: op.change.before, after: op.change.after ?? null };
  return {
    ...c, productId: op.product?._id ?? null, productName: op.product?.name ?? null, displayName: op.product ? fmt(ctx.lang).name(op.product) : null, isNewProduct: Boolean(op.product?.isNew),
    quantity: op.quantity, unit: op.unit, unitPrice: op.computedUnitPrice != null ? round2(op.computedUnitPrice) : op.unitPrice, totalAmount: op.computedTotal ?? op.totalAmount, usedListPrice: Boolean(op.usedListPrice),
    stockBefore: op.product?.stock?.qty ?? null, stockAfter: op.product && op.baseQuantity != null && !op.awaiting && STOCK_KINDS.has(op.kind) ? (op.kind === 'adjustment' ? op.baseQuantity : round3(Math.max(0, (op.product.stock?.qty ?? 0) + (REMOVES.has(op.kind) ? -1 : 1) * op.baseQuantity))) : null,
    baseUnit: op.product?.baseUnit ?? null, customerName: op.customerName, expenseCategory: op.expenseCategory, description: op.description,
  };
}

async function respond(session, ctx, out, meta = {}) {
  session.state = out.state ?? 'idle';
  if (session.state === 'idle') { session.pending = null; session.pendingExpiresAt = null; if (!out.keepActive) session.activeProductId = null; } else {
    session.pendingExpiresAt = new Date(Date.now() + PENDING_MS); session.markModified('pending');
  }
  let text = out.text ?? say(out.code, out.data, ctx.lang);
  let language = ctx.lang;
  if (session.state === 'awaiting_confirmation' && !session.messages.some((m) => m.role === 'assistant')) text += say('YES_NO_HINT', {}, ctx.lang); // once per conversation
  if (!hasTemplates(session.language)) ({ text, language } = await localizeReply(text, session.language));
  if (meta.transcript) session.messages.push({ role: 'user', text: meta.transcript, at: new Date() });
  session.messages.push({ role: 'assistant', text, at: new Date() });
  session.messages = session.messages.slice(-20);
  session.expiresAt = new Date(Date.now() + SESSION_MS);
  try { await session.save(); } catch (e) {
    // Two requests for one conversation at once. A finished save is still reported; anything else is asked to repeat.
    if (e.name !== 'VersionError') throw e;
    if (!out.result) throw new HttpError(409, 'SESSION_BUSY', 'Another request for this conversation is still running. Please try again.');
  }
  return {
    sessionId: session._id, state: session.state, reply: { text, speech: forSpeech(text, language), language, code: out.code ?? null }, language: session.language, card: card(session.pending, ctx), options: session.pending?.options ?? [],
    result: out.result ?? null, activeProduct: session.activeProductId && ctx.active ? { _id: ctx.active._id, name: ctx.active.name } : null, transcript: meta.transcript ?? null, engine: meta.engine ?? null, engineNote: meta.engineNote ?? null,
  };
}

const sourceOf = (session, meta) => (session.activeProductId ? 'scan' : meta.source === 'typed' ? 'typed' : 'voice');

export async function handleText(business, session, transcript, meta = {}) {
  const text = String(transcript ?? '').trim().slice(0, 500);
  if (!text) throw new HttpError(400, 'TRANSCRIPT_EMPTY', 'No speech text was received. Please try again.');
  const asked = askedLanguage(text);
  const naming = ['customer', 'product'].includes(session.pending?.awaiting); // a person's or product's name says nothing about the language
  const heard = asked ?? (naming ? null : spokenLanguage(text));
  if (heard && (hasTemplates(heard) || canTranslate())) session.language = heard;
  const ctx = await context(business, session);
  const info = { ...meta, transcript: text, engine: 'dialogue' };
  const op = session.pending;
  if (asked) return respond(session, ctx, { code: 'LANGUAGE_SET', state: session.state, keepActive: true }, info);

  if (op) {
    if (isNo(text)) return respond(session, ctx, { code: 'CANCELLED' }, info);
    if (session.state === 'awaiting_confirmation' && (isYes(text) || agreesToChange(text, op.kind))) return confirm(business, session, op.id, info, ctx);
    if (op.awaiting === 'shortage') {
      const id = shortageAnswer(op, text);
      if (id) { applyOption(op, id); return respond(session, ctx, advance(op, ctx), info); }
    }
    if (session.state === 'awaiting_clarification' && op.awaiting !== 'shortage' && applyAnswer(op, text, ctx)) return respond(session, ctx, advance(op, ctx), info);
  }

  const today = dayKey(new Date(), business.timezone);
  const r = await understand(text, { today, productDocs: ctx.products, customers: ctx.customers, activeProduct: ctx.active?.name ?? null });
  Object.assign(info, { engine: r.engine, engineNote: r.engineNote });
  const e = r.entities;
  const newProductNamed = op?.product && e.product_name && matchProduct(e.product_name, ctx.products).product?.name !== op.product.name;
  const restated = KIND_OF[r.intent] && op && KIND_OF[r.intent](e) !== op.kind;
  // Editing a draft is only allowed when the sentence names no other product and no other kind of entry.
  if (op && session.state === 'awaiting_confirmation' && !newProductNamed && !restated && ['UNKNOWN', 'GENERAL_QUERY', 'PURCHASE', 'SALE', 'TRANSACTION_CORRECTION'].includes(r.intent) && applyEdit(op, text)) {
    return respond(session, ctx, advance(op, ctx), info);
  }
  if (r.intent.endsWith('_QUERY') && r.intent !== 'GENERAL_QUERY' || r.intent === 'DAILY_SUMMARY') {
    const answer = await answerQuery(r.intent, e, ctx); // a question does not disturb what is waiting to be saved
    return respond(session, ctx, { ...answer, state: session.state, keepActive: true }, info);
  }
  if (r.intent === 'TRANSACTION_CORRECTION' || r.intent === 'TRANSACTION_REVERSAL') {
    const c = await buildChange(r.intent, e, ctx);
    if (c.error) return respond(session, ctx, { code: c.error[0], data: c.error[1] }, info);
    session.pending = c.op;
    return respond(session, ctx, advance(c.op, ctx), info);
  }
  // After a scan, "20 packets, 12 rupees each" alone means stock coming in.
  const intent = KIND_OF[r.intent] ? r.intent : ctx.active && (e.quantity != null || e.unit_price != null) ? 'PURCHASE' : null;
  if (!intent) return respond(session, ctx, { code: 'NOT_UNDERSTOOD', state: session.state, keepActive: true }, info);
  session.pending = buildOperation(intent, e); // replaces any unfinished operation, which is never saved
  return respond(session, ctx, advance(session.pending, ctx), info);
}

/** Saves the pending operation. Safe to repeat: a second call with the same operation returns the saved entry. */
export async function confirm(business, session, operationId, meta = {}, loaded = null) {
  const ctx = loaded ?? await context(business, session);
  const op = session.pending;
  if (!op || op.id !== operationId) {
    const saved = operationId ? await Transaction.findOne({ businessId: business._id, idempotencyKey: String(operationId) }).lean() : null;
    if (saved) return respond(session, ctx, await describeSaved(saved), meta);
    return respond(session, ctx, { code: 'NOTHING_PENDING', state: session.state, keepActive: true }, meta);
  }
  if (session.state !== 'awaiting_confirmation') throw new HttpError(409, 'NOT_READY', 'Something is still missing from this entry.');
  try {
    return await respond(session, ctx, await save(op, ctx, sourceOf(session, meta)), meta);
  } catch (err) {
    if (err.code === 'POSSIBLE_DUPLICATE') { op.force = true; return respond(session, ctx, { state: 'awaiting_confirmation', code: 'DUPLICATE' }, meta); }
    if (err.code === 'OVERPAYMENT') { op.force = true; return respond(session, ctx, { state: 'awaiting_confirmation', code: 'OVERPAYMENT', data: { customerName: op.customerName, owed: Math.max(0, err.extra.owed) } }, meta); }
    if (err.code === 'INSUFFICIENT_STOCK' && REMOVES.has(op.kind)) { op.product.stock = { ...op.product.stock, qty: err.extra.available }; return respond(session, ctx, advance(op, ctx), meta); }
    if (['INSUFFICIENT_STOCK', 'ALREADY_CHANGED'].includes(err.code)) return respond(session, ctx, { code: 'REFUSED', data: { message: err.message } }, meta);
    throw err; // the draft is untouched, so the owner can simply try again
  }
}

export async function choose(business, session, optionId) {
  const ctx = await context(business, session);
  const op = session.pending;
  if (!op) return respond(session, ctx, { code: 'NOTHING_PENDING' });
  const rest = applyOption(op, String(optionId));
  if (optionId === 'cancel') return respond(session, ctx, { code: 'CANCELLED' });
  if (rest === 'new_product') op.product = { name: op.newName, baseUnit: op.unit ? NEW_UNIT[op.unit] ?? op.unit : null, catalogueKey: op.newKey, packaging: [], sellingPrice: null, stock: { qty: 0, avgCost: null }, isNew: true };
  else if (rest) { const p = ctx.products.find((x) => String(x._id) === rest); if (!p) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'); op.product = productView(p); }
  return respond(session, ctx, advance(op, ctx));
}

export async function cancel(business, session) {
  return respond(session, await context(business, session), { code: 'CANCELLED' });
}

/** Scanning sets the product for the next sentence and drops any unfinished operation about something else. */
export async function setActiveProduct(business, session, productId) {
  session.pending = null; session.state = 'idle'; session.activeProductId = productId;
  const ctx = await context(business, session);
  if (!ctx.active) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  return respond(session, ctx, { code: 'ACTIVE', data: { product: ctx.active }, keepActive: true });
}
