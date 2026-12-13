import mongoose from 'mongoose';
import '../../src/models/Customer.js';
import '../../src/models/AuditLog.js';
import '../../src/models/InventoryMovement.js';
import '../../src/models/ConversationSession.js';
import '../../src/models/User.js';
import Transaction from '../../src/models/Transaction.js';
import { Product } from '../../src/models/Product.js';
import Business from '../../src/models/Business.js';

/** Each test file gets its own throwaway database on the development replica set. */
export async function connect(name) {
  const base = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27027/?replicaSet=rs0';
  await mongoose.connect(base, { dbName: `dukaan_test_${name}_${Date.now()}`, serverSelectionTimeoutMS: 5000 });
  for (const m of Object.values(mongoose.models)) { await m.createCollection(); await m.syncIndexes(); }
}
export async function disconnect() { await mongoose.connection.db.dropDatabase(); await mongoose.disconnect(); }
export const makeBusiness = (o = {}) => Business.create({ name: 'Test Kirana', language: 'en', ...o });
export const stock = async (id) => (await Product.findById(id).lean()).stock;
export const countTx = (businessId, f = {}) => Transaction.countDocuments({ businessId, ...f });
