/** Rounding helpers. Money is rupees with 2 decimals; quantities keep 3 (grams / ml). */
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round3 = (n) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/**
 * Works out total and unit price from what was actually said.
 * `basis` remembers which one the owner stated, so a later quantity correction keeps the right figure fixed.
 */
export function computePrice({ quantity, unitPrice = null, totalAmount = null }) {
  if (totalAmount != null && unitPrice != null) {
    const expected = round2(quantity * unitPrice);
    if (Math.abs(expected - totalAmount) > 0.01) return { mismatch: true, expected };
    return { totalAmount: round2(totalAmount), unitPrice, basis: 'unit' };
  }
  if (totalAmount != null) return { totalAmount: round2(totalAmount), unitPrice: totalAmount / quantity, basis: 'total' };
  if (unitPrice != null) return { totalAmount: round2(quantity * unitPrice), unitPrice, basis: 'unit' };
  return { totalAmount: null, unitPrice: null, basis: null };
}
