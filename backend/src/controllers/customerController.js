import Customer, { normalizeName } from '../models/Customer.js';
import Transaction from '../models/Transaction.js';
import { HttpError } from '../middleware/errorHandler.js';
import { requireObjectId } from '../services/queryParams.js';
import { buildCustomerBalances, withRunningBalance } from '../domain/customers.js';

const CREDIT = { $in: ['credit', 'payment_received'] };

export async function list(req, res) {
  const businessId = req.business._id;
  const [customers, txns] = await Promise.all([Customer.find({ businessId }).sort({ name: 1 }).lean(), Transaction.find({ businessId, status: 'confirmed', type: CREDIT }).select('type amount customerId date').lean()]);
  res.json({ items: buildCustomerBalances(customers, txns) });
}

export async function create(req, res) {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) throw new HttpError(400, 'NAME_REQUIRED', 'Customer name is required.');
  const businessId = req.business._id, nameKey = normalizeName(name);
  if (await Customer.exists({ businessId, nameKey })) throw new HttpError(409, 'CUSTOMER_EXISTS', 'A customer with this name already exists.');
  res.status(201).json({ customer: await Customer.create({ businessId, name, nameKey, phone: String(req.body?.phone || '').trim().slice(0, 20) }) });
}

export async function detail(req, res) {
  const businessId = req.business._id;
  const customer = await Customer.findOne({ _id: requireObjectId(req.params.id, 'customer'), businessId }).lean();
  if (!customer) throw new HttpError(404, 'NOT_FOUND', 'Customer not found.');
  const all = await Transaction.find({ businessId, customerId: customer._id, status: 'confirmed' }).sort({ date: -1, createdAt: -1 }).lean();
  const [summary] = buildCustomerBalances([customer], all.filter((t) => t.type === 'credit' || t.type === 'payment_received'));
  res.json({ customer: summary, history: withRunningBalance(all).slice(0, 200) });
}

/** Only customers without any transactions can be removed (keeps ledger history intact). */
export async function remove(req, res) {
  const filter = { _id: requireObjectId(req.params.id, 'customer'), businessId: req.business._id };
  if (await Transaction.exists({ businessId: req.business._id, customerId: req.params.id })) throw new HttpError(409, 'CUSTOMER_HAS_HISTORY', 'This customer has ledger entries and cannot be deleted.');
  if (!(await Customer.findOneAndDelete(filter))) throw new HttpError(404, 'NOT_FOUND', 'Customer not found.');
  res.json({ ok: true });
}
