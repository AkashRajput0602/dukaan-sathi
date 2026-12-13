export const UNITS = ['kg', 'gram', 'litre', 'ml', 'packet', 'piece', 'dozen', 'box', 'bundle'];
export const CATEGORIES = ['Grains', 'Pulses', 'Essentials', 'Vegetables', 'Dairy', 'Snacks', 'Beverages', 'Household', 'Personal care', 'Other'];
export const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Salary', 'Transportation', 'Maintenance', 'Packaging', 'Phone/internet', 'Other'];
export const PAYMENTS = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank', credit: 'On credit' };
const FAMILY = [['kg', 'gram'], ['litre', 'ml'], ['piece', 'dozen']];
/** Units the server can convert for this product. */
export const unitsFor = (p) => (p ? [...new Set([p.baseUnit, ...(FAMILY.find((f) => f.includes(p.baseUnit)) ?? []), ...(p.packaging ?? []).map((x) => x.unit)])] : UNITS);
export const TYPE_META = {
  sale: { label: 'Sale', tone: 'gain' }, credit: { label: 'Sale on credit', tone: 'due' }, purchase: { label: 'Purchase', tone: 'brand' }, expense: { label: 'Expense', tone: 'loss' }, payment_received: { label: 'Payment received', tone: 'gain' },
  opening_stock: { label: 'Opening stock', tone: 'neutral' }, adjustment: { label: 'Stock adjustment', tone: 'neutral' }, damaged: { label: 'Damaged', tone: 'loss' }, expired: { label: 'Expired', tone: 'loss' },
};
export const STOCK_META = { ok: { label: 'In stock', tone: 'gain' }, low: { label: 'Low stock', tone: 'due' }, out: { label: 'Out of stock', tone: 'loss' } };
