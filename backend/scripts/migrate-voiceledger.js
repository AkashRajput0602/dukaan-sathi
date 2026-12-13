/**
 * Copies an existing VoiceLedger database into one Dukaan Saathi shop. The old database is only read.
 * Register the shop first, then:
 *   VOICELEDGER_URI=mongodb://localhost:27017/voiceledger DUKAAN_LOGIN=<phone or email> npm run migrate
 * Safe to run again: entries already copied are skipped. Old sales had no product or cost, so they arrive as general
 * sales and are shown as "cost unknown" instead of being given an invented profit.
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { normalizeLogin } from '../src/services/auth.js';
import { User } from '../src/models/User.js';
import Business from '../src/models/Business.js';
import Customer, { normalizeName } from '../src/models/Customer.js';
import Transaction, { EXPENSE_CATEGORIES } from '../src/models/Transaction.js';

const source = process.env.VOICELEDGER_URI;
if (!source || !process.env.DUKAAN_LOGIN) { console.error('Set VOICELEDGER_URI and DUKAAN_LOGIN. See the top of this file.'); process.exit(1); }
const old = await mongoose.createConnection(source, { serverSelectionTimeoutMS: 8000 }).asPromise();
await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
const user = await User.findOne({ login: normalizeLogin(process.env.DUKAAN_LOGIN) });
const business = user && await Business.findById(user.businessId);
if (!business) { console.error('No shop found for that login. Register in the app first.'); process.exit(1); }

const businessId = business._id, ids = new Map();
let customers = 0, entries = 0, skipped = 0;
for await (const c of old.db.collection('customers').find({})) {
  const name = String(c.name ?? '').trim(), nameKey = normalizeName(name);
  if (!nameKey) continue;
  let row = await Customer.findOne({ businessId, nameKey });
  if (!row) { row = await Customer.create({ businessId, name, nameKey, phone: c.phone || '' }); customers += 1; }
  ids.set(String(c._id), row._id);
}
for await (const t of old.db.collection('transactions').find({})) {
  const idempotencyKey = `voiceledger-${t._id}`;
  if (!['sale', 'credit', 'expense', 'payment_received'].includes(t.type) || await Transaction.exists({ businessId, idempotencyKey })) { skipped += 1; continue; }
  await Transaction.create({
    businessId, type: t.type, amount: t.amount, description: t.description || '', date: t.date ?? t.createdAt, orderSeq: t.createdAt ?? t.date,
    expenseCategory: t.type === 'expense' ? (EXPENSE_CATEGORIES.includes(t.category) ? t.category : 'Other') : null,
    customerId: ids.get(String(t.customerId)) ?? null, customerName: t.customerName || '', language: t.language || 'en',
    source: ['voice', 'typed', 'manual', 'demo'].includes(t.source) ? t.source : 'manual', isDemo: Boolean(t.isDemo), idempotencyKey,
  });
  entries += 1;
}
console.log(`Copied ${customers} customers and ${entries} entries into "${business.name}". Skipped ${skipped}. The old database was not changed.`);
await old.close(); await mongoose.disconnect();
