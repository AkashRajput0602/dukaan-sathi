import { round2, round3 } from './money.js';

/**
 * Weighted-average costing by replay. `movements` must be in effective order.
 * Each: { id, type, quantity (signed, base unit), totalCost|null }.
 * knownQty is the part of the stock whose cost is known; avg = value / knownQty.
 * @returns { qty, value, knownQty, avgCost, costs: Map(id -> { totalCost, unitCost, costStatus }) }
 */
export function replay(movements) {
  let qty = 0, knownQty = 0, value = 0, lastCost = null;
  const costs = new Map();
  const avg = () => (knownQty > 0 ? value / knownQty : lastCost);

  for (const m of movements) {
    if (m.quantity >= 0) {
      const q = m.quantity;
      let total = m.totalCost;
      // Stock found during a count is valued at the current average; a purchase without a price stays unknown.
      if (total == null && m.type === 'adjustment' && avg() != null) total = round2(avg() * q);
      const intoStock = qty < 0 ? Math.max(0, q + qty) : q; // first fills any shortfall left by back-dated entries
      if (total != null && q > 0) {
        value = round2(value + (total * intoStock) / q);
        knownQty = round3(knownQty + intoStock);
        lastCost = total / q;
      }
      qty = round3(qty + q);
      costs.set(m.id, { totalCost: total, unitCost: total != null && q > 0 ? total / q : null, costStatus: total == null ? 'unknown' : 'actual' });
    } else {
      const q = -m.quantity;
      const unit = avg();
      const complete = qty >= q && Math.abs(knownQty - qty) < 0.0005;
      const total = unit == null ? null : round2(unit * q);
      const left = round3(qty - q);
      if (left <= 0) { value = 0; knownQty = 0; }
      else {
        const knownOut = complete ? q : knownQty * (q / qty);
        value = Math.max(0, round2(value - (complete ? total : (unit ?? 0) * knownOut)));
        knownQty = round3(knownQty - knownOut);
      }
      if (unit != null) lastCost = unit;
      qty = left;
      costs.set(m.id, { totalCost: total, unitCost: unit, costStatus: total == null ? 'unknown' : complete ? 'actual' : 'estimated' });
    }
  }
  return { qty, knownQty, value, avgCost: avg(), costs };
}
