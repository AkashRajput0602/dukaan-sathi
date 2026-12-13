import { randomUUID } from 'node:crypto';
import AuditLog from '../models/AuditLog.js';
import ConversationSession from '../models/ConversationSession.js';
import Customer from '../models/Customer.js';
import InventoryMovement from '../models/InventoryMovement.js';
import Transaction from '../models/Transaction.js';
import { Product, ProductBarcode } from '../models/Product.js';
import { atomically } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { addDaysKey, dayKey, localInstant } from '../domain/time.js';
import { createProduct } from './products.js';
import { recordEntry } from './ledger.js';

// name, unit, category, opening quantity, cost, selling price, low-stock level, sold per sale, sells every n days, extra
const P = [
  ['Rice', 'kg', 'Grains', 90, 50, 70, 25, 5, 2, { catalogueKey: 'rice' }], ['Wheat', 'kg', 'Grains', 40, 32, 40, 10, 2, 3, { catalogueKey: 'wheat' }],
  ['Wheat flour', 'kg', 'Grains', 60, 38, 46, 15, 2, 1, { catalogueKey: 'wheat_flour' }], ['Sugar', 'kg', 'Essentials', 48, 42, 48, 10, 1.5, 1, { catalogueKey: 'sugar' }],
  ['Lentils', 'kg', 'Pulses', 20, 110, 135, 5, 1, 2, { catalogueKey: 'lentils' }], ['Chickpeas', 'kg', 'Pulses', 15, 80, 100, 4, 0.5, 3, { catalogueKey: 'chickpeas' }],
  ['Maggi Masala Noodles 70g', 'packet', 'Snacks', 60, 12, 14, 20, 2, 1, { brand: 'Maggi', aliases: ['Maggi', 'मैगी', 'मॅगी', 'ಮ್ಯಾಗಿ'], barcode: '8901058000290', packDescription: '70 g' }],
  ['Parle-G Biscuit', 'packet', 'Snacks', 80, 4.2, 5, 25, 2, 1, { brand: 'Parle', aliases: ['Parle G', 'पारले जी', 'ಪಾರ್ಲೆ ಜಿ'] }],
  ['Sunflower Oil 1L', 'packet', 'Essentials', 24, 128, 145, 8, 1, 2, { aliases: ['sunflower oil'] }], ['Tata Salt 1kg', 'packet', 'Essentials', 30, 22, 28, 8, 1, 2, { brand: 'Tata', aliases: ['tata namak'] }],
];
const EXPENSES = [[33, 'Rent', 1200, 'Shop rent'], [11, 'Rent', 1200, 'Shop rent'], [27, 'Electricity', 240, 'Electricity bill'], [20, 'Transportation', 150, 'Tempo for stock'], [12, 'Packaging', 80, 'Carry bags'], [8, 'Phone/internet', 199, 'Mobile recharge'], [5, 'Transportation', 120, 'Tempo for stock']];

/** Fills an empty shop with 35 days of records made through the real ledger, all marked as demo. */
export async function seedDemo(business, now = new Date()) {
  const businessId = business._id;
  if (await Transaction.exists({ businessId })) throw new HttpError(409, 'SHOP_NOT_EMPTY', 'Sample data can only be added to a shop that has no entries yet.');
  const today = dayKey(now, business.timezone);
  const at = (ago, hour) => localInstant(addDaysKey(today, -ago), business.timezone, hour);
  const save = (entry) => recordEntry(business, { language: 'en', source: 'demo', idempotencyKey: `demo-${randomUUID()}`, ...entry }, { isDemo: true, force: true });
  const made = [];
  for (const [name, baseUnit, category, qty, cost, price, reorderThreshold, per, every, extra] of P) {
    const existing = await Product.findOne({ businessId, name });
    const p = existing ?? await createProduct(businessId, { name, baseUnit, category, sellingPrice: price, reorderThreshold, barcodeSource: 'seed', ...extra });
    await save({ type: 'opening_stock', date: at(35, 8), items: [{ productId: p._id, quantity: qty, unit: baseUnit, unitPrice: cost }] });
    made.push({ p, price, per, every, left: qty });
  }
  for (let ago = 24; ago >= 1; ago--) {
    const items = made.filter((m, i) => (ago + i) % m.every === 0 && m.left - m.per >= 0).map((m) => { m.left -= m.per; return { productId: m.p._id, quantity: m.per, unit: m.p.baseUnit, unitPrice: m.price }; });
    for (let i = 0; i < items.length; i += 3) await save({ type: 'sale', date: at(ago, 10 + i), paymentMethod: i % 2 ? 'upi' : 'cash', items: items.slice(i, i + 3) });
  }
  for (const [ago, expenseCategory, amount, description] of EXPENSES) await save({ type: 'expense', date: at(ago, 18), expenseCategory, amount, description });
  return { products: made.length, transactions: await Transaction.countDocuments({ businessId }) };
}

/** Removes everything from a shop that only contains demo entries. Refuses as soon as one real entry exists. */
export async function clearDemo(business) {
  const businessId = business._id;
  return atomically(async (session) => {
    if (await Transaction.exists({ businessId, isDemo: false }).session(session)) throw new HttpError(409, 'REAL_ENTRIES_EXIST', 'This shop now has real entries, so sample data cannot be removed in one step.');
    for (const M of [Transaction, InventoryMovement, AuditLog, ProductBarcode, Product, Customer, ConversationSession]) await M.deleteMany({ businessId }, { session });
    return { ok: true };
  });
}
