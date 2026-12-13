import { round2, round3 } from './money.js';
import { addDaysKey, dayKey, daysBetween } from './time.js';

/** Null when a percentage would mislead: nothing to compare with, or a figure that turned negative. */
export const pctChange = (cur, prev) => (prev > 0 && cur >= 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
const isSale = (t) => t.type === 'sale' || t.type === 'credit';

/**
 * Profit and loss for confirmed transactions.
 * Gross profit = revenue - COGS. Sales whose cost is unknown are left out of gross profit and reported separately.
 * Purchases are stock, not an expense: they only affect cash flow.
 */
export function summarize(txns) {
  const s = { revenue: 0, costedRevenue: 0, uncostedRevenue: 0, cogs: 0, grossProfit: 0, expenses: 0, netProfit: 0, purchases: 0, stockLoss: 0, cashIn: 0, cashOut: 0, cashFlow: 0, saleCount: 0, estimatedCost: false };
  for (const t of txns) {
    if (t.status && t.status !== 'confirmed') continue;
    if (isSale(t)) {
      s.saleCount += 1;
      s.revenue += t.amount;
      if (t.type === 'sale' && t.paymentMethod !== 'credit') s.cashIn += t.amount;
      let costed = 0;
      for (const i of t.items ?? []) {
        if (i.cogs == null) continue;
        costed += i.totalAmount; s.cogs += i.cogs;
        if (i.costStatus === 'estimated') s.estimatedCost = true;
      }
      s.costedRevenue += costed;
      s.uncostedRevenue += t.amount - costed;
    } else if (t.type === 'payment_received') s.cashIn += t.amount;
    else if (t.type === 'expense') { s.expenses += t.amount; s.cashOut += t.amount; }
    else if (t.type === 'purchase') { s.purchases += t.amount ?? 0; if (t.paymentMethod !== 'credit') s.cashOut += t.amount ?? 0; }
    else if (t.type === 'damaged' || t.type === 'expired') for (const i of t.items ?? []) s.stockLoss += i.cogs ?? 0;
  }
  s.grossProfit = s.costedRevenue - s.cogs;
  s.netProfit = s.grossProfit - s.expenses;
  s.cashFlow = s.cashIn - s.cashOut;
  for (const k of Object.keys(s)) if (typeof s[k] === 'number' && k !== 'saleCount') s[k] = round2(s[k]);
  return { ...s, profitStatus: s.uncostedRevenue > 0 ? 'incomplete' : s.estimatedCost ? 'estimated' : 'complete' };
}

/** One row per local day (or month for long ranges), zero-filled so gaps are visible. */
export function trend(txns, { from, to, tz }) {
  const monthly = daysBetween(from, to) > 62;
  const keyOf = (k) => (monthly ? k.slice(0, 7) : k);
  const buckets = new Map();
  for (let k = from; k <= to; k = addDaysKey(k, 1)) if (!buckets.has(keyOf(k))) buckets.set(keyOf(k), []);
  for (const t of txns) buckets.get(keyOf(dayKey(t.date, tz)))?.push(t);
  return [...buckets].map(([date, list]) => { const s = summarize(list); return { date, revenue: s.revenue, grossProfit: s.grossProfit, expenses: s.expenses, netProfit: s.netProfit, cogs: s.cogs, purchases: s.purchases }; });
}

export function productPerformance(txns) {
  const map = new Map();
  for (const t of txns) {
    if (!isSale(t) || (t.status && t.status !== 'confirmed')) continue;
    for (const i of t.items ?? []) {
      const id = String(i.productId);
      const r = map.get(id) ?? { productId: id, name: i.productName, category: i.category || 'Other', unit: i.baseUnit, quantity: 0, revenue: 0, cogs: 0, grossProfit: 0, costKnown: true };
      r.quantity = round3(r.quantity + i.baseQuantity); r.revenue = round2(r.revenue + i.totalAmount);
      if (i.cogs == null) r.costKnown = false; else { r.cogs = round2(r.cogs + i.cogs); r.grossProfit = round2(r.grossProfit + i.totalAmount - i.cogs); }
      map.set(id, r);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

export function groupSum(rows, key, value) {
  const m = new Map();
  for (const r of rows) m.set(r[key], round2((m.get(r[key]) ?? 0) + r[value]));
  return [...m].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}

/** Stock status for a product. "Below threshold" is strict, as specified. */
export const stockStatus = (p) => (p.stock.qty <= 0 ? 'out' : p.reorderThreshold > 0 && p.stock.qty < p.reorderThreshold ? 'low' : 'ok');

export const MIN_DAYS_FOR_REORDER = 7;
/**
 * Suggested restock: two weeks of average sales plus the reorder threshold, minus what is on the shelf.
 * Returns null unless there is at least a week of sales history for the product.
 */
export function suggestReorder(product, { soldQty, historyDays }) {
  if (historyDays < MIN_DAYS_FOR_REORDER || !(soldQty > 0)) return null;
  const perDay = soldQty / historyDays;
  const need = perDay * 14 + (product.reorderThreshold || 0) - product.stock.qty;
  if (need <= 0) return null;
  return { quantity: Math.ceil(need), perDay: round3(perDay), daysLeft: Math.floor(product.stock.qty / perDay) };
}

/** Facts, estimates and recommendations derived from records only. `code` + `data` let clients localise the text. */
export function buildInsights({ week, prevWeek, prevWeekHasData, top, low, month, expenseByCategory = [], prevExpenseByCategory = [] }) {
  const out = [];
  for (const p of low.slice(0, 4)) {
    out.push({ kind: 'fact', tone: p.stock.qty <= 0 ? 'bad' : 'warn', code: p.stock.qty <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK', data: { productId: p._id, name: p.name, qty: p.stock.qty, unit: p.baseUnit, threshold: p.reorderThreshold } });
    if (p.suggested) out.push({ kind: 'recommendation', tone: 'info', code: 'RESTOCK', data: { productId: p._id, name: p.name, quantity: p.suggested.quantity, unit: p.baseUnit, perDay: p.suggested.perDay } });
  }
  if (top[0]) out.push({ kind: 'fact', tone: 'good', code: 'TOP_PRODUCT', data: { productId: top[0].productId, name: top[0].name, revenue: top[0].revenue, quantity: top[0].quantity, unit: top[0].unit } });
  const change = prevWeekHasData ? pctChange(week.revenue, prevWeek.revenue) : null;
  if (change != null) out.push({ kind: 'fact', tone: change >= 0 ? 'good' : 'warn', code: change >= 0 ? 'SALES_UP' : 'SALES_DOWN', data: { pct: Math.abs(change), revenue: week.revenue, previous: prevWeek.revenue } });
  for (const c of expenseByCategory) {
    const pct = pctChange(c.total, prevExpenseByCategory.find((x) => x.name === c.name)?.total ?? 0);
    if (pct != null && pct >= 25) out.push({ kind: 'fact', tone: 'warn', code: 'EXPENSE_UP', data: { category: c.name, pct, amount: c.total } });
  }
  if (month.uncostedRevenue > 0) out.push({ kind: 'estimate', tone: 'warn', code: 'PROFIT_INCOMPLETE', data: { amount: month.uncostedRevenue } });
  return out;
}
