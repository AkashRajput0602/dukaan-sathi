import AuditLog from '../models/AuditLog.js';
import Transaction, { PAYMENT_METHODS, TYPES } from '../models/Transaction.js';
import { HttpError } from '../middleware/errorHandler.js';
import { correctEntry, recordEntry, reverseEntry } from '../services/ledger.js';
import { withDisplayNames } from '../services/names.js';
import { asInt, asObjectId, asString, requireObjectId } from '../services/queryParams.js';
import { addDaysKey, dateForKey, isDayKey, localInstant } from '../domain/time.js';

const GROUPS = { purchases: ['purchase'], sales: ['sale', 'credit'], expenses: ['expense'], adjustments: ['adjustment', 'damaged', 'expired', 'opening_stock'], payments: ['payment_received'] };
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function list(req, res) {
  // Query values are untrusted: each is coerced to a plain value so operator objects never reach the filter.
  const { business, query } = req;
  const filter = { businessId: business._id };
  const type = asString(query.type, 20), group = asString(query.group, 20), q = asString(query.q, 60), from = asString(query.from, 10), to = asString(query.to, 10);
  if (TYPES.includes(type)) filter.type = type; else if (GROUPS[group]) filter.type = { $in: GROUPS[group] };
  if (asString(query.status, 10) !== 'all') filter.status = 'confirmed';
  if (query.productId) { const id = asObjectId(query.productId); if (!id) throw new HttpError(400, 'BAD_ID', 'Invalid product'); filter['items.productId'] = id; }
  if (isDayKey(from) || isDayKey(to)) {
    filter.date = {};
    if (isDayKey(from)) filter.date.$gte = localInstant(from, business.timezone);
    if (isDayKey(to)) filter.date.$lt = localInstant(addDaysKey(to, 1), business.timezone);
  }
  const min = asInt(query.min, null), max = asInt(query.max, null);
  if (query.min !== undefined && query.min !== '' && min != null) filter.amount = { $gte: min };
  if (query.max !== undefined && query.max !== '' && max != null) filter.amount = { ...filter.amount, $lte: max };
  if (q) { const rx = new RegExp(escapeRegex(q), 'i'); filter.$or = [{ description: rx }, { customerName: rx }, { supplier: rx }, { expenseCategory: rx }, { 'items.productName': rx }]; }
  const limit = Math.min(Math.max(asInt(query.limit, 50), 1), 500), skip = Math.max(asInt(query.skip, 0), 0);
  const [items, total, sums] = await Promise.all([
    Transaction.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit).lean(), Transaction.countDocuments(filter),
    Transaction.aggregate([{ $match: Transaction.find(filter).cast(Transaction) }, { $group: { _id: null, amount: { $sum: { $ifNull: ['$amount', 0] } } } }]),
  ]);
  res.json({ items: await withDisplayNames(business, items), total, totalAmount: Math.round((sums[0]?.amount ?? 0) * 100) / 100 });
}

/** A plain day (YYYY-MM-DD) is read in the shop's timezone. */
const withDate = (body, business) => ({ ...body, date: isDayKey(body?.date) ? dateForKey(body.date, business.timezone) : body?.date });

export async function create(req, res) {
  const r = await recordEntry(req.business, withDate(req.body, req.business), { force: req.body?.force === true, onShortage: req.body?.onShortage === 'adjust' ? 'adjust' : 'reject' });
  res.status(r.duplicate ? 200 : 201).json(r);
}

export async function detail(req, res) {
  const t = await Transaction.findOne({ _id: requireObjectId(req.params.id, 'transaction'), businessId: req.business._id }).lean();
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'Transaction not found.');
  const chain = [];
  for (let id = t.correctsId; id && chain.length < 20;) { const p = await Transaction.findOne({ _id: id, businessId: req.business._id }).lean(); if (!p) break; chain.push(p); id = p.correctsId; }
  const audit = await AuditLog.find({ businessId: req.business._id, entityId: { $in: [t._id, ...chain.map((c) => c._id)] } }).sort({ createdAt: -1 }).lean();
  res.json({ ...await withDisplayNames(req.business, { transaction: t, previousVersions: chain }), audit });
}

export async function correct(req, res) {
  const body = withDate(req.body, req.business);
  if (body.date === undefined) delete body.date;
  res.json(await correctEntry(req.business, requireObjectId(req.params.id, 'transaction'), body, { idempotencyKey: asString(req.body?.idempotencyKey, 100) || undefined }));
}
export async function reverse(req, res) { res.json(await reverseEntry(req.business, requireObjectId(req.params.id, 'transaction'))); }
export { PAYMENT_METHODS };
