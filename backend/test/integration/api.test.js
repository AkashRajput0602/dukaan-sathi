import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import AuditLog from '../../src/models/AuditLog.js';
import ConversationSession from '../../src/models/ConversationSession.js';
import { connect, disconnect } from './helpers.js';

env.sarvamApiKey = ''; env.anthropicApiKey = '';
let server, base, n = 0;
before(async () => { await connect('api'); server = createApp().listen(0); base = `http://127.0.0.1:${server.address().port}/api`; });
after(async () => { server.close(); await disconnect(); });

async function call(token, method, path, body, raw) {
  const res = await fetch(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(raw ? { 'content-type': raw } : body ? { 'content-type': 'application/json' } : {}) }, body: raw ? body : body && JSON.stringify(body) });
  return { status: res.status, body: /json/.test(res.headers.get('content-type')) ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
/** One owner on one device: remembers the conversation the way the apps do. */
async function owner(language = 'hi') {
  const r = await call(null, 'POST', '/auth/register', { login: `98${String(Date.now() % 1e4).padStart(4, '0')}${String(n++).padStart(4, '0')}`, password: 'test-pass-1', shopName: 'Test Kirana', language });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const token = r.body.token, o = { token, sessionId: null };
  o.api = async (m, p, b) => { const x = await call(token, m, p, b); assert.ok(x.status < 300, `${m} ${p} ${x.status} ${JSON.stringify(x.body)}`); return x.body; };
  o.raw = (m, p, b) => call(token, m, p, b);
  const turn = (path) => async (b) => { const x = await o.api('POST', `/assistant/${path}`, { sessionId: o.sessionId, ...b }); o.sessionId = x.sessionId; o.last = x; return x; };
  o.say = (text) => turn('text')({ text, source: 'device' });
  o.yes = () => turn('confirm')({ operationId: o.last.card.operationId });
  o.choose = (optionId) => turn('choose')({ optionId });
  o.scan = (productId) => turn('active-product')({ productId });
  o.cancel = () => turn('cancel')({});
  o.qty = async (name) => (await o.api('GET', '/products')).items.find((p) => p.name === name)?.stock.qty;
  return o;
}

test('demo flow: scan, voice purchase, voice sale, expense, questions and correction share one set of books', async () => {
  const o = await owner();
  // 1. A known barcode, then "Add 20 packets at 12 rupees each"
  await o.api('POST', '/products', { name: 'Maggi Masala Noodles 70g', baseUnit: 'packet', barcode: '8901058000290', aliases: ['Maggi'] });
  const hit = await o.api('GET', '/barcodes/8901058000290?format=EAN_13');
  let r = await o.scan(hit.product._id);
  assert.equal(r.activeProduct.name, 'Maggi Masala Noodles 70g');
  r = await o.say('Add 20 packets at 12 rupees each');
  assert.equal(r.state, 'awaiting_confirmation');
  assert.equal(r.card.totalAmount, 240);
  assert.equal(await o.qty('Maggi Masala Noodles 70g'), 0, 'nothing is saved before yes');
  r = await o.yes();
  assert.equal(r.state, 'idle');
  assert.equal(await o.qty('Maggi Masala Noodles 70g'), 20);

  // 2. Mixed-language purchase of a product the shop does not have yet
  await o.say('30 kilo chawal kharida 50 rupaye kilo'); await o.yes();
  r = await o.say('20 kilo chawal kharida, 1000 rupaye diye');
  assert.equal(r.card.quantity, 20); assert.equal(r.card.totalAmount, 1000); assert.equal(r.card.unitPrice, 50); assert.equal(r.card.stockAfter, 50);
  r = await o.say('haan');
  assert.equal(r.state, 'idle', r.reply.text);
  assert.equal(await o.qty('Rice'), 50);

  // 3. Sale: the worked example from the brief, 45 kg left, COGS 250, gross profit 100
  await o.say('5 kilo chawal 350 rupaye mein becha');
  r = await o.yes();
  assert.equal(await o.qty('Rice'), 45);
  assert.equal(r.result.items[0].cogs, 250);

  // 4. Expense
  await o.say('Aaj electricity bill 500 rupaye diya');
  assert.equal(o.last.card.expenseCategory, 'Electricity');
  await o.yes();

  // 5. Questions, answered from the same records as the reports
  r = await o.say('Kitna chawal bacha hai?');
  assert.match(r.reply.text, /45/); assert.equal(r.state, 'idle');
  r = await o.say('Aaj kitna munafa hua?');
  const rep = await o.api('GET', '/reports/period?range=today');
  assert.equal(rep.totals.grossProfit, 100); assert.equal(rep.totals.netProfit, -400); assert.equal(rep.totals.purchases, 2740);
  assert.match(r.reply.text, /400/);

  // 6. Correction: the latest purchase was 25 kg, not 20
  r = await o.say('Pichli purchase 20 nahi, 25 kilo thi');
  assert.equal(r.card.kind, 'correction'); assert.equal(r.state, 'awaiting_confirmation');
  r = await o.yes();
  assert.equal(await o.qty('Rice'), 50);
  const list = await o.api('GET', '/transactions?status=all&type=purchase');
  assert.deepEqual(list.items.map((t) => t.status).sort(), ['confirmed', 'confirmed', 'confirmed', 'corrected']);
  const fixed = await o.api('GET', `/transactions/${r.result._id}`);
  assert.equal(fixed.previousVersions.length, 1); assert.ok(fixed.audit.length >= 1);

  // 7. Another device on the same account sees the same numbers at once
  assert.equal((await o.api('GET', '/products')).items.find((p) => p.name === 'Rice').stock.qty, 50);
});

test('the assistant asks for what is missing instead of guessing', async () => {
  const o = await owner('en');
  let r = await o.say('I bought rice');
  assert.equal(r.reply.code, 'ASK_QUANTITY');
  r = await o.say('10 kilo');
  assert.equal(r.reply.code, 'ASK_COST');
  r = await o.say('500 rupees');
  assert.equal(r.state, 'awaiting_confirmation'); assert.equal(r.card.totalAmount, 500); assert.equal(r.card.unitPrice, 50);
  r = await o.say('no, 12 kilo'); // a correction to the draft, or a plain no; never a save
  assert.equal(await o.qty('Rice'), undefined);
});

test('shortage is never hidden: sell what is there, adjust openly, or cancel', async () => {
  const o = await owner('en');
  await o.say('bought 3 kg sugar for 120 rupees'); await o.yes();
  let r = await o.say('sold 5 kg sugar for 250 rupees');
  assert.equal(r.reply.code, 'SHORTAGE');
  assert.deepEqual(r.options.map((x) => x.id), ['sell_available', 'adjust', 'cancel']);
  r = await o.choose('sell_available');
  assert.equal(r.reply.code, 'ASK_PRICE', 'the old total was for 5 kg, so the price is asked again');
  r = await o.say('150 rupees');
  assert.equal(r.card.quantity, 3); await o.yes();
  assert.equal(await o.qty('Sugar'), 0);
  await o.say('sold 2 kg sugar for 100 rupees');
  await o.choose('adjust'); await o.yes();
  assert.equal(await o.qty('Sugar'), 0);
  const adj = await o.api('GET', '/transactions?group=adjustments');
  assert.equal(adj.items.length, 1);
});

test('confirming twice, after cancelling, or an old card never saves twice', async () => {
  const o = await owner('en');
  await o.say('electricity bill 500 rupees paid');
  const operationId = o.last.card.operationId;
  const [a, b] = await Promise.all([1, 2].map(() => o.raw('POST', '/assistant/confirm', { sessionId: o.sessionId, operationId })));
  assert.ok([a, b].every((x) => x.status === 200 || x.status === 409), JSON.stringify([a.body, b.body]));
  assert.ok([a, b].some((x) => x.status === 200));
  await o.raw('POST', '/assistant/confirm', { sessionId: o.sessionId, operationId });
  assert.equal((await o.api('GET', '/transactions')).total, 1);
  await o.say('rent 900 rupees paid'); const stale = o.last.card.operationId;
  await o.cancel();
  const again = await o.api('POST', '/assistant/confirm', { sessionId: o.sessionId, operationId: stale });
  assert.equal(again.reply.code, 'NOTHING_PENDING');
  assert.equal((await o.api('GET', '/transactions')).total, 1);
});

test('an unanswered draft expires and "yes" later saves nothing', async () => {
  const o = await owner('en');
  await o.say('electricity bill 500 rupees paid');
  await ConversationSession.updateOne({ _id: o.sessionId }, { pendingExpiresAt: new Date(Date.now() - 1000) });
  await o.say('yes');
  assert.equal((await o.api('GET', '/transactions')).total, 0);
});

test('a question in the middle of a draft is answered and the draft stays', async () => {
  const o = await owner('en');
  await o.say('bought 10 kg rice for 500 rupees');
  const id = o.last.card.operationId;
  const r = await o.say('how much did I sell today?');
  assert.equal(r.state, 'awaiting_confirmation'); assert.equal(r.card.operationId, id);
  await o.say('yes');
  assert.equal(await o.qty('Rice'), 10);
});

test('one shop can never read or change another shop’s data', async () => {
  const a = await owner('en'), b = await owner('en');
  const { product } = await a.api('POST', '/products', { name: 'Soap', baseUnit: 'piece', barcode: '8901058000290' });
  const { transaction } = await a.api('POST', '/transactions', { type: 'purchase', items: [{ productId: product._id, quantity: 5, unit: 'piece', unitPrice: 10 }] });
  const { customer } = await a.api('POST', '/customers', { name: 'Ramesh' });
  await a.say('electricity bill 500 rupees paid');
  for (const [m, p, body] of [
    ['GET', `/products/${product._id}`], ['PATCH', `/products/${product._id}`, { name: 'X' }], ['POST', `/products/${product._id}/barcodes`, { barcode: '4006381333931' }],
    ['GET', `/transactions/${transaction._id}`], ['POST', `/transactions/${transaction._id}/correct`, { items: [{ quantity: 1 }] }], ['POST', `/transactions/${transaction._id}/reverse`, {}],
    ['GET', `/customers/${customer._id}`], ['DELETE', `/customers/${customer._id}`], ['POST', '/transactions', { type: 'sale', items: [{ productId: product._id, quantity: 1, unit: 'piece', unitPrice: 10 }] }],
    ['POST', '/assistant/active-product', { productId: product._id }],
  ]) { const r = await b.raw(m, p, body); assert.equal(r.status, 404, `${m} ${p} gave ${r.status}`); }
  assert.equal((await b.api('GET', `/products/${product._id}/history`)).items.length, 0);
  assert.equal((await b.api('GET', '/products')).items.length, 0);
  const hijack = await b.api('POST', '/assistant/confirm', { sessionId: a.sessionId, operationId: a.last.card.operationId });
  assert.equal(hijack.reply.code, 'NOTHING_PENDING');
  assert.equal((await a.api('GET', `/products/${product._id}`)).product.stock.qty, 5);
});

test('signed-out, wrong-password and signed-out-again requests are refused', async () => {
  for (const p of ['/me', '/products', '/transactions', '/reports/period', '/insights']) assert.equal((await call(null, 'GET', p)).status, 401, p);
  const o = await owner('en');
  assert.equal((await call(null, 'POST', '/auth/login', { login: 'nobody@example.com', password: 'wrong-pass' })).status, 401);
  assert.equal((await call(null, 'POST', '/auth/login', { login: { $ne: '' }, password: { $ne: '' } })).status, 400);
  await o.api('POST', '/auth/logout');
  assert.equal((await o.raw('GET', '/me')).status, 401);
});

test('voice without a speech provider says so instead of pretending', async () => {
  const o = await owner('en');
  const r = await call(o.token, 'POST', '/assistant/audio', Buffer.alloc(2000), 'audio/mp4');
  assert.equal(r.status, 503); assert.equal(r.body.error, 'STT_NOT_CONFIGURED');
  const cfg = await call(null, 'GET', '/config');
  assert.equal(cfg.body.providers.stt.provider, 'device');
  assert.ok(!JSON.stringify(cfg.body).includes('apiKey'));
});

test('sample data is made of real ledger entries and can be removed only while no real entry exists', async () => {
  const o = await owner('en');
  const s = await o.api('POST', '/demo');
  assert.ok(s.transactions > 40);
  const items = (await o.api('GET', '/products')).items;
  assert.ok(items.every((p) => p.stock.qty >= 0)); assert.ok(items.some((p) => p.status === 'low'));
  const rep = await o.api('GET', '/reports/period?range=last30');
  assert.ok(rep.totals.revenue > 0); assert.equal(rep.totals.profitStatus, 'complete');
  assert.equal(Math.round((rep.totals.revenue - rep.totals.cogs) * 100), Math.round(rep.totals.grossProfit * 100));
  assert.equal(Math.round(rep.trend.reduce((a, t) => a + t.revenue, 0) * 100), Math.round(rep.totals.revenue * 100));
  assert.ok((await o.api('GET', '/insights')).items.length);
  await o.api('GET', '/reports/inventory');
  // The sample sales were written seconds ago; a real sale that looks the same is not a repeat of them.
  const rice = (await o.api('GET', '/products')).items.find((x) => x.name === 'Rice');
  const sale = (key) => ({ type: 'sale', items: [{ productId: rice._id, quantity: 5, unit: 'kg', totalAmount: 350 }], idempotencyKey: key });
  assert.equal((await o.raw('POST', '/transactions', sale('real-1'))).status, 201);
  assert.equal((await o.raw('POST', '/transactions', sale('real-2'))).status, 409, 'two real ones still are');
  assert.equal((await o.raw('POST', '/demo')).status, 409);
  await o.api('POST', '/transactions', { type: 'expense', amount: 10, expenseCategory: 'Other' });
  assert.equal((await o.raw('DELETE', '/demo')).status, 409);
  const p = await owner('en'); await p.api('POST', '/demo'); await p.api('DELETE', '/demo');
  assert.equal((await p.api('GET', '/transactions?status=all')).total, 0);
});

test('CSV import reports each bad row and keeps the good ones; search works by name and barcode', async () => {
  const o = await owner('en');
  const r = await o.api('POST', '/products/import', { rows: [{ name: 'Tea', unit: 'packet', quantity: 10, purchaseCost: 80, barcode: '4006381333931' }, { name: 'Tea', unit: 'packet' }, { name: '', unit: 'kg' }, { name: 'Ghee', unit: 'banana' }] });
  assert.equal(r.created, 1); assert.deepEqual(r.results.map((x) => x.ok), [true, false, false, false]);
  for (const q of ['tea', '4006381333931']) assert.equal((await o.api('GET', `/products?q=${q}`)).items.length, 1, q);
  assert.equal((await o.raw('GET', '/barcodes/4006381333932')).status, 400);
  await o.api('PATCH', '/business', { externalLookup: false, onboarded: true, language: 'mr' });
  const miss = await o.api('GET', '/barcodes/8901058851298');
  assert.equal(miss.product, null); assert.equal(miss.suggestion, null);
  assert.equal((await o.raw('PATCH', '/business', { timezone: 'Mars/Base' })).status, 400);
  assert.ok(await AuditLog.countDocuments() > 0);
});

test('replies come in the owner’s language for all four supported languages', async () => {
  for (const [lang, script, text] of [['hi', /लिख दूँ/, '20 किलो चावल खरीदा, 1000 रुपये दिए'], ['mr', /लिहून ठेवू/, '20 किलो तांदूळ 1000 रुपयांना घेतला'], ['kn', /ಬರೆದುಕೊಳ್ಳಲಾ/, '20 ಕೆಜಿ ಅಕ್ಕಿ 1000 ರೂಪಾಯಿಗೆ ಖರೀದಿಸಿದೆ'], ['en', /write it down/, 'Bought 20 kilo rice for 1000 rupees']]) {
    const o = await owner(lang);
    const r = await o.say(text);
    assert.match(r.reply.text, script); assert.match(r.reply.text, /1,?000/); assert.equal(r.reply.language, lang);
  }
});

test('the assistant answers in the language it is spoken to, and shortages can be settled by voice', async () => {
  const o = await owner('hi');
  let r = await o.say('20 kilo chawal kharida 1000 rupaye diye'); assert.equal(r.reply.language, 'hi');
  r = await o.say('haan likh do'); assert.equal(r.state, 'idle', r.reply.text); assert.ok(r.result);
  r = await o.say('किती तांदूळ शिल्लक आहे?'); assert.equal(r.reply.language, 'mr'); assert.equal(r.language, 'mr'); assert.match(r.reply.text, /20 किलो उरलं आहे/);
  r = await o.say('marathi madhe bola'); assert.equal(r.reply.code, 'LANGUAGE_SET');
  r = await o.say('25 किलो तांदूळ 1750 रुपयांना विकला'); assert.equal(r.reply.code, 'SHORTAGE'); assert.equal(r.card.awaiting, 'shortage');
  r = await o.say('hata do'); assert.ok(!r.result, 'nothing may be saved by an unclear answer');
  r = await o.say('25 किलो तांदूळ 1750 रुपयांना विकला'); r = await o.say('जास्त होतं');
  assert.equal(r.state, 'awaiting_confirmation', r.reply.text); assert.equal(r.card.quantity, 25);
  r = await o.say('नको'); assert.ok(!r.result);
  assert.equal((await o.api('GET', '/products?q=rice')).items[0].stock.qty, 20);
});
