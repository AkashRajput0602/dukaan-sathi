/**
 * Read-only backup of every collection to a timestamped folder of Extended-JSON (.jsonl) files.
 * Preserves ObjectId and Date types. Writes a manifest with document counts and SHA-256 checksums,
 * and verifies each count against the database. It never modifies or deletes any data.
 *
 *   MONGODB_URI='mongodb://127.0.0.1:27027/dukaan_saathi?replicaSet=rs0' node scripts/backup.js
 *
 * `mongodump` (MongoDB Database Tools) is the recommended primary backup; this script is an
 * independent, human-readable second copy that needs only Node.js.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
const uri = env.mongoUri;
const { EJSON } = mongoose.mongo.BSON;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve(process.env.BACKUP_DIR || 'backups', stamp);

await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
const db = mongoose.connection.db;
fs.mkdirSync(outDir, { recursive: true });

const manifest = { createdAt: new Date().toISOString(), database: db.databaseName, collections: {} };
let ok = true;

for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
  if (name.startsWith('system.')) continue;
  const file = path.join(outDir, `${name}.jsonl`);
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'w');
  let written = 0;
  for await (const doc of db.collection(name).find({})) {
    const line = EJSON.stringify(doc, { relaxed: false }) + '\n';
    fs.writeSync(fd, line);
    hash.update(line);
    written += 1;
  }
  fs.closeSync(fd);
  const expected = await db.collection(name).countDocuments({});
  const match = expected === written;
  if (!match) ok = false; // documents may be added while the script runs; re-run if this happens
  manifest.collections[name] = { documents: written, countInDbAfterwards: expected, sha256: hash.digest('hex'), file: path.basename(file), countsMatch: match };
  console.log(`${match ? 'OK  ' : 'WARN'} ${name}: ${written} documents -> ${file}`);
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
await mongoose.disconnect();
console.log(ok ? `\nBackup complete: ${outDir}` : `\nBackup finished with count mismatches (data changed during backup). Run it again: ${outDir}`);
process.exit(ok ? 0 : 2);
