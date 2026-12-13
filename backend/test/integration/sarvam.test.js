import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { connect, disconnect } from './helpers.js';

/** A stand-in for api.sarvam.ai that checks our requests against the documented contract. It proves our side only. */
let api, mock, base, token, seen, reply;
before(async () => {
  await connect('sarvam');
  mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      const raw = Buffer.concat(chunks).toString('latin1');
      seen.push({ path: req.url, key: req.headers['api-subscription-key'], type: req.headers['content-type'], raw });
      const r = reply(req.url, raw);
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r.body ?? {}));
    });
  }).listen(0);
  env.sarvamApiKey = 'test-key'; env.anthropicApiKey = ''; env.sarvamBaseUrl = `http://127.0.0.1:${mock.address().port}`;
  api = createApp().listen(0); base = `http://127.0.0.1:${api.address().port}/api`;
  token = (await (await fetch(`${base}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: '9876500001', password: 'test-pass-1', shopName: 'Mock', language: 'hi' }) })).json()).token;
});
after(async () => { api.close(); mock.close(); await disconnect(); });
beforeEach(() => { seen = []; });

const send = async (path, body, type = 'application/json') => { const r = await fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': type }, body: type === 'application/json' ? JSON.stringify(body) : body }); return { status: r.status, type: r.headers.get('content-type'), body: /json/.test(r.headers.get('content-type')) ? await r.json() : Buffer.from(await r.arrayBuffer()) }; };
const intent = (o) => ({ body: { choices: [{ message: { content: JSON.stringify({ intent: 'PURCHASE', entities: { product_name: 'rice', quantity: 20, unit: 'kg', unit_price: null, total_amount: 1000, customer_name: null, expense_category: null, payment_method: null, transaction_date: null, description: null, period: null, target_type: null, adjustment_reason: null, ...o }, confidence: 0.9 }) } }] } });

test('audio goes to Saaras v4, the text to Sarvam-105B, and the totals come from our own arithmetic', async () => {
  reply = (p) => (p === '/speech-to-text' ? { body: { transcript: '20 किलो चावल खरीदा 1000 रुपये दिए', language_code: 'hi-IN', language_probability: 0.97 } } : intent({ unit_price: 77 })); // 77 was never spoken
  const r = await send('/assistant/audio', Buffer.alloc(4000, 1), 'audio/mp4');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(seen.map((s) => s.path), ['/speech-to-text', '/v2/chat/completions']);
  assert.ok(seen.every((s) => s.key === 'test-key'));
  assert.match(seen[0].type, /^multipart\/form-data/); assert.match(seen[0].raw, /saaras:v4/); assert.match(seen[0].raw, /name="language_code"\r\n\r\nunknown/);
  assert.match(seen[1].raw, /"sarvam-105b"/); assert.match(seen[1].raw, /json_schema/);
  assert.equal(r.body.engine, 'sarvam'); assert.equal(r.body.speech.model, 'saaras:v4');
  assert.equal(r.body.card.totalAmount, 1000); assert.equal(r.body.card.unitPrice, 50, 'an invented price is dropped');
  assert.ok(!JSON.stringify(r.body).includes('test-key'));
});

test('when the model fails or answers nonsense, the labelled local rules take over', async () => {
  for (const bad of [{ status: 403 }, { body: { choices: [{ message: { content: 'sure! here you go' } }] } }, { body: { choices: [{ message: { content: '{"intent":"DROP_TABLE"}' } }] } }]) {
    reply = () => bad;
    const r = await send('/assistant/text', { text: 'aaj bijli ka bill 500 rupaye diya' });
    assert.equal(r.status, 200); assert.equal(r.body.engine, 'rules'); assert.ok(r.body.engineNote); assert.equal(r.body.card.kind, 'expense');
  }
});

test('speech failures are clear errors and retry only when it helps', async () => {
  reply = () => ({ status: 403 });
  let r = await send('/assistant/audio', Buffer.alloc(4000, 1), 'audio/webm;codecs=opus');
  assert.equal(r.status, 502); assert.equal(r.body.error, 'PROVIDER_BAD_KEY'); assert.equal(seen.length, 1);
  seen = []; reply = () => ({ status: 429 });
  r = await send('/assistant/audio', Buffer.alloc(4000, 1), 'audio/webm');
  assert.equal(r.status, 429); assert.equal(seen.length, 2);
  reply = () => ({ body: { transcript: '' } });
  assert.equal((await send('/assistant/audio', Buffer.alloc(4000, 1), 'audio/webm')).status, 422);
  assert.equal((await send('/assistant/audio', Buffer.alloc(10), 'audio/webm')).status, 400);
  assert.equal((await send('/assistant/audio', Buffer.alloc(3.5 * 1024 * 1024), 'audio/webm')).status, 413);
});

test('Bulbul returns playable audio in the reply language', async () => {
  reply = () => ({ body: { audios: [Buffer.from('mp3-bytes').toString('base64')] } });
  const r = await send('/assistant/speak', { text: 'नमस्ते', language: 'hi' });
  assert.equal(r.status, 200); assert.equal(r.type, 'audio/mpeg'); assert.equal(r.body.toString(), 'mp3-bytes');
  const sent = JSON.parse(Buffer.from(seen[0].raw, 'latin1').toString('utf8'));
  assert.equal(sent.model, 'bulbul:v4-flash'); assert.equal(sent.language_code, 'hi-IN');
});
