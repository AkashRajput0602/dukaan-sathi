/** Starts a private single-node MongoDB replica set for development (port 27027, data in .data/). Ctrl+C stops it. */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const PORT = 27027;
const dbPath = process.env.DUKAAN_DB_PATH || fileURLToPath(new URL('../../.data/mongo', import.meta.url));
mkdirSync(dbPath, { recursive: true });
const winRoot = 'C:/Program Files/MongoDB/Server';
const found = existsSync(winRoot) ? readdirSync(winRoot).map((v) => `${winRoot}/${v}/bin/mongod.exe`).filter(existsSync).pop() : null;
const bin = process.env.MONGOD_PATH || found || 'mongod';

const child = spawn(bin, ['--replSet', 'rs0', '--port', String(PORT), '--bind_ip', '127.0.0.1', '--dbpath', dbPath, '--oplogSize', '128', '--wiredTigerCacheSizeGB', '0.25', '--quiet'], { stdio: ['ignore', 'ignore', 'inherit'] });
child.on('error', (e) => { console.error(`Could not start mongod (${e.message}). Install MongoDB 6+ or set MONGOD_PATH.`); process.exit(1); });
child.on('exit', (code) => { console.log(`[db] mongod stopped (${code})`); process.exit(code ?? 0); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill());

const conn = await mongoose.createConnection(`mongodb://127.0.0.1:${PORT}/?directConnection=true`, { serverSelectionTimeoutMS: 20000 }).asPromise();
const admin = conn.db.admin();
try { await admin.command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${PORT}` }] } }); } catch (e) { if (e.codeName !== 'AlreadyInitialized') throw e; }
while (!(await admin.command({ hello: 1 })).isWritablePrimary) await new Promise((r) => setTimeout(r, 200));
await conn.close();
console.log(`[db] ready on 127.0.0.1:${PORT} (replica set rs0)`);
