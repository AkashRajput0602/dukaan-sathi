import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('bufferCommands', false); // fail fast instead of hanging when DB is down

let transactional = false;
export const dbReady = () => mongoose.connection.readyState === 1;
export const dbTransactional = () => transactional;

/** Stock and money must be saved together, which MongoDB only supports on a replica set (one node is enough). */
export async function checkTransactional() {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  transactional = Boolean(hello.setName || hello.msg === 'isdbgrid');
  if (!transactional) console.error('[db] MongoDB is not a replica set, so saving is disabled. Run "npm run db" or see README.');
  return transactional;
}

/** Runs fn inside a transaction. The driver retries it on write conflicts, so fn must not have outside side effects. */
export async function atomically(fn) {
  const session = await mongoose.startSession();
  try {
    let out;
    await session.withTransaction(async () => { out = await fn(session); }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    return out;
  } finally {
    await session.endSession();
  }
}

/** Connects in the background and retries forever, so the API (and UI) start even if MongoDB is slow. */
export function connectWithRetry() {
  const attempt = async () => {
    try {
      await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 4000 });
      await checkTransactional();
      console.log('[db] connected');
    } catch (err) {
      console.error(`[db] connection failed (${err.message}); retrying in 3s`);
      setTimeout(attempt, 3000);
    }
  };
  mongoose.connection.on('disconnected', () => console.warn('[db] disconnected'));
  attempt();
}
