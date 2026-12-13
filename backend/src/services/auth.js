import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { AuthSession, User } from '../models/User.js';
import Business from '../models/Business.js';
import { LANGUAGES } from '../providers/languages.js';
import { atomically } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';

const scrypt = promisify(scryptCb);
const DAYS = 30;
const sha = (t) => createHash('sha256').update(t).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 32)).toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':').map((h) => Buffer.from(h, 'hex'));
  return timingSafeEqual(await scrypt(password, salt, 32), hash);
}

/** Accepts an email or an Indian phone number in any common spelling. */
export function normalizeLogin(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 120) return s;
  const digits = s.replace(/[\s()-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
  if (/^\d{10}$/.test(digits)) return digits;
  throw new HttpError(400, 'LOGIN_INVALID', 'Enter a 10-digit phone number or an email address.');
}

async function issue(user) {
  const token = randomBytes(32).toString('base64url');
  await AuthSession.create({ tokenHash: sha(token), userId: user._id, businessId: user.businessId, expiresAt: new Date(Date.now() + DAYS * 86400000) });
  return token;
}

export async function register({ login, password, shopName, ownerName, language } = {}) {
  const id = normalizeLogin(login);
  if (typeof password !== 'string' || password.length < 6 || password.length > 200) throw new HttpError(400, 'PASSWORD_WEAK', 'Password needs at least 6 characters.');
  const name = String(shopName ?? '').trim().slice(0, 80);
  if (!name) throw new HttpError(400, 'SHOP_NAME_REQUIRED', 'Please enter your shop name.');
  const passwordHash = await hashPassword(password);
  const taken = () => new HttpError(409, 'LOGIN_TAKEN', 'An account with this phone or email already exists. Please sign in.');
  if (await User.exists({ login: id })) throw taken();
  try {
    const { user, business } = await atomically(async (session) => {
      const [business] = await Business.create([{ name, ownerName: String(ownerName ?? '').trim().slice(0, 80), language: LANGUAGES.some((l) => l.code === language) ? language : 'hi' }], { session });
      const [user] = await User.create([{ login: id, passwordHash, businessId: business._id }], { session });
      return { user, business };
    });
    return { token: await issue(user), business };
  } catch (err) {
    if (err?.code === 11000) throw taken();
    throw err;
  }
}

const DUMMY = hashPassword('not-a-real-password'); // keeps timing equal when the account does not exist
export async function signIn({ login, password } = {}) {
  const user = await User.findOne({ login: normalizeLogin(login) }).select('+passwordHash');
  const ok = await verifyPassword(String(password ?? ''), user?.passwordHash ?? await DUMMY);
  if (!user || !ok) throw new HttpError(401, 'LOGIN_FAILED', 'Phone/email or password is incorrect.');
  return { token: await issue(user), business: await Business.findById(user.businessId) };
}

export const signOut = (token) => AuthSession.deleteOne({ tokenHash: sha(token) });

/** Every business route runs behind this; req.business is the only source of the business id. */
export async function requireAuth(req, _res, next) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
  const s = token && await AuthSession.findOne({ tokenHash: sha(token), expiresAt: { $gt: new Date() } }).lean();
  const business = s && await Business.findById(s.businessId);
  if (!business) return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
  req.token = token; req.business = business;
  next();
}
