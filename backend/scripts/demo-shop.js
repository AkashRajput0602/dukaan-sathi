/**
 * Creates one ready-to-show shop with 35 days of sample entries. Run again to get a fresh copy: only an unedited
 * demo shop is ever rebuilt. Choose the sign-in with DEMO_LOGIN and DEMO_PASSWORD; without them a password is made up and printed once.
 *   npm run demo
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { AuthSession, User } from '../src/models/User.js';
import Business from '../src/models/Business.js';
import { hashPassword, normalizeLogin, register } from '../src/services/auth.js';
import { clearDemo, seedDemo } from '../src/services/demo.js';

const login = normalizeLogin(process.env.DEMO_LOGIN || '9000000001');
const password = process.env.DEMO_PASSWORD || randomBytes(6).toString('base64url');
await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
for (const m of Object.values(mongoose.models)) await m.createCollection();
try {
  let user = await User.findOne({ login }), business;
  if (user) {
    business = await Business.findById(user.businessId);
    await clearDemo(business);
    await User.updateOne({ _id: user._id }, { passwordHash: await hashPassword(password) });
    await AuthSession.deleteMany({ userId: user._id });
  } else ({ business } = await register({ login, password, shopName: 'Sharma Kirana Store', ownerName: 'Demo owner', language: process.env.DEMO_LANGUAGE || 'hi' }));
  await Business.updateOne({ _id: business._id }, { onboarded: true });
  const r = await seedDemo(business);
  console.log(`Demo shop ready: ${r.products} products, ${r.transactions} entries.\n  Sign in: ${login}\n  Password: ${process.env.DEMO_PASSWORD ? '(the one you set)' : password}`);
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { await mongoose.disconnect(); }
