import Transaction from '../models/Transaction.js';
import { Product } from '../models/Product.js';
import { HttpError } from '../middleware/errorHandler.js';
import { addDaysKey, dayKey, daysBetween, isDayKey, localInstant, resolveRange } from '../domain/time.js';
import { buildInsights, groupSum, pctChange, productPerformance, stockStatus, suggestReorder, summarize, trend } from '../domain/reports.js';
import { round2, round3 } from '../domain/money.js';

const RANGES = ['today', 'yesterday', 'week', 'month', 'last30', 'custom'];

export function parseRange(q, tz, now = new Date()) {
  const range = RANGES.includes(q?.range) ? q.range : 'today';
  if (range === 'custom' && (!isDayKey(q.from) || !isDayKey(q.to) || q.from > q.to || daysBetween(q.from, q.to) > 731)) {
    throw new HttpError(400, 'RANGE_INVALID', 'Choose a valid date range of at most two years.');
  }
  return resolveRange({ range, from: q?.from, to: q?.to }, tz, now);
}

const inSpan = (businessId, { start, end }) => Transaction.find({ businessId, status: 'confirmed', date: { $gte: start, $lt: end } }).lean();
const firstDay = async (b) => {
  const t = await Transaction.findOne({ businessId: b._id, status: 'confirmed' }).sort({ date: 1 }).select('date').lean();
  return t ? dayKey(t.date, b.timezone) : null;
};
const expenseGroups = (txns) => groupSum(txns.filter((t) => t.type === 'expense').map((t) => ({ c: t.expenseCategory || 'Other', amount: t.amount })), 'c', 'amount');

/** Products with stock status and, where a week of sales exists, a restock suggestion. */
export async function stockView(business, now = new Date()) {
  const tz = business.timezone;
  const today = dayKey(now, tz);
  const products = await Product.find({ businessId: business._id, active: true }).sort({ name: 1 }).lean();
  const sales = await inSpan(business._id, { start: localInstant(addDaysKey(today, -29), tz), end: localInstant(addDaysKey(today, 1), tz) });
  const sold = new Map(), first = new Map();
  for (const t of sales) if (t.type === 'sale' || t.type === 'credit') for (const i of t.items) {
    const id = String(i.productId), k = dayKey(t.date, tz);
    sold.set(id, (sold.get(id) ?? 0) + i.baseQuantity);
    if (!first.has(id) || k < first.get(id)) first.set(id, k);
  }
  return products.map((p) => {
    const id = String(p._id);
    const status = stockStatus(p);
    const historyDays = first.has(id) ? daysBetween(first.get(id), today) + 1 : 0;
    return { ...p, status, soldLast30: round3(sold.get(id) ?? 0), suggested: status === 'ok' ? null : suggestReorder(p, { soldQty: sold.get(id) ?? 0, historyDays }) };
  });
}

export const valuation = (products) => ({
  value: round2(products.reduce((s, p) => s + p.stock.value, 0)),
  productCount: products.length,
  unvaluedCount: products.filter((p) => p.stock.qty > 0 && p.stock.knownQty + 0.0005 < p.stock.qty).length,
  lowCount: products.filter((p) => p.status !== 'ok' && (p.reorderThreshold > 0 || p.stock.qty <= 0)).length,
});
export const lowStock = (products) => products.filter((p) => p.status === 'low' || (p.status === 'out' && (p.reorderThreshold > 0 || p.soldLast30 > 0)));

/** Everything the dashboards and reports show for one period. A comparison is given only if records cover the earlier period. */
export async function periodReport(business, query, now = new Date()) {
  const tz = business.timezone;
  const r = parseRange(query, tz, now);
  const [cur, prev, first, products] = await Promise.all([inSpan(business._id, r.current), inSpan(business._id, r.previous), firstDay(business), stockView(business, now)]);
  const totals = summarize(cur);
  const previous = first && first <= r.previous.from ? summarize(prev) : null;
  const top = productPerformance(cur);
  return {
    range: r.range, from: r.current.from, to: r.current.to, timezone: tz, totals,
    previous: previous && { from: r.previous.from, to: r.previous.to, ...previous },
    change: previous && Object.fromEntries(['revenue', 'grossProfit', 'expenses', 'netProfit'].map((k) => [k, pctChange(totals[k], previous[k])])),
    trend: trend(cur, { from: r.current.from, to: r.current.to, tz }),
    topProducts: top, categories: groupSum(top, 'category', 'revenue'), expenseByCategory: expenseGroups(cur),
    inventory: valuation(products), lowStock: lowStock(products).map(({ aliases, ...p }) => p), asOf: now.toISOString(),
  };
}

export async function insights(business, now = new Date()) {
  const tz = business.timezone;
  const w = resolveRange({ range: 'week' }, tz, now), m = resolveRange({ range: 'month' }, tz, now);
  const [week, prevWeek, month, prevMonth, first, products] = await Promise.all([inSpan(business._id, w.current), inSpan(business._id, w.previous), inSpan(business._id, m.current), inSpan(business._id, m.previous), firstDay(business), stockView(business, now)]);
  return buildInsights({
    week: summarize(week), prevWeek: summarize(prevWeek), prevWeekHasData: Boolean(first && first <= w.previous.from), top: productPerformance(week), low: lowStock(products), month: summarize(month),
    expenseByCategory: expenseGroups(month), prevExpenseByCategory: first && first <= m.previous.from ? expenseGroups(prevMonth) : [],
  });
}

/** Stock that has not sold for 30 days. Only judged when the product has been tracked for at least that long. */
export async function inventoryReport(business, now = new Date()) {
  const products = await stockView(business, now);
  const ids = products.map((p) => p._id);
  const rows = await Transaction.aggregate([
    { $match: { businessId: business._id, status: 'confirmed', 'items.productId': { $in: ids } } }, { $unwind: '$items' },
    { $group: { _id: '$items.productId', firstSeen: { $min: '$date' }, lastSale: { $max: { $cond: [{ $in: ['$type', ['sale', 'credit']] }, '$date', null] } } } },
  ]);
  const seen = new Map(rows.map((r) => [String(r._id), r]));
  const cutoff = new Date(now.getTime() - 30 * 86400000);
  const deadStock = products.filter((p) => { const s = seen.get(String(p._id)); return p.stock.qty > 0 && s && s.firstSeen <= cutoff && (!s.lastSale || s.lastSale <= cutoff); })
    .map((p) => ({ _id: p._id, name: p.name, qty: p.stock.qty, unit: p.baseUnit, value: p.stock.value, lastSale: seen.get(String(p._id)).lastSale }));
  return { ...valuation(products), products: products.map(({ aliases, ...p }) => p), deadStock, deadStockValue: round2(deadStock.reduce((s, d) => s + d.value, 0)) };
}
