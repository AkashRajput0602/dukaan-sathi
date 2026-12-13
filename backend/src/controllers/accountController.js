import Business from '../models/Business.js';
import Customer from '../models/Customer.js';
import Transaction from '../models/Transaction.js';
import { Product } from '../models/Product.js';
import { HttpError } from '../middleware/errorHandler.js';
import { register, signIn, signOut } from '../services/auth.js';
import { isTimezone } from '../domain/time.js';
import { LANGUAGES } from '../providers/languages.js';

const view = (b) => ({ _id: b._id, name: b.name, ownerName: b.ownerName, category: b.category, language: b.language, currency: b.currency, timezone: b.timezone, onboarded: b.onboarded, externalLookup: b.externalLookup });

export async function registerOwner(req, res) { const r = await register(req.body); res.status(201).json({ token: r.token, business: view(r.business) }); }
export async function login(req, res) { const r = await signIn(req.body); res.json({ token: r.token, business: view(r.business) }); }
export async function logout(req, res) { await signOut(req.token); res.json({ ok: true }); }
export const me = (req, res) => res.json({ business: view(req.business) });

export async function updateBusiness(req, res) {
  const b = req.body ?? {}, patch = {};
  if (b.name !== undefined) { patch.name = String(b.name).trim().slice(0, 80); if (!patch.name) throw new HttpError(400, 'SHOP_NAME_REQUIRED', 'Please enter your shop name.'); }
  if (b.ownerName !== undefined) patch.ownerName = String(b.ownerName).trim().slice(0, 80);
  if (b.category !== undefined) patch.category = String(b.category).trim().slice(0, 40);
  if (b.language !== undefined) { if (!LANGUAGES.some((l) => l.code === b.language)) throw new HttpError(400, 'LANGUAGE_INVALID', 'This language is not supported.'); patch.language = b.language; }
  if (b.currency !== undefined) { if (!/^[A-Z]{3}$/.test(b.currency)) throw new HttpError(400, 'CURRENCY_INVALID', 'Choose a valid currency.'); patch.currency = b.currency; }
  if (b.timezone !== undefined) { if (!isTimezone(b.timezone)) throw new HttpError(400, 'TIMEZONE_INVALID', 'Choose a valid timezone.'); patch.timezone = b.timezone; }
  for (const k of ['onboarded', 'externalLookup']) if (b[k] !== undefined) patch[k] = b[k] === true;
  res.json({ business: view(await Business.findByIdAndUpdate(req.business._id, patch, { new: true })) });
}

/** A cheap marker that changes whenever this shop's records change. Clients poll it and reload only when it moves. */
export async function changes(req, res) {
  const last = await Promise.all([Product, Transaction, Customer, Business].map((M) => M.findOne(M === Business ? { _id: req.business._id } : { businessId: req.business._id }).sort({ updatedAt: -1 }).select('updatedAt').lean()));
  const total = await Transaction.countDocuments({ businessId: req.business._id });
  res.json({ marker: [...last.map((d) => d?.updatedAt?.getTime() ?? 0), total].join('-') });
}
