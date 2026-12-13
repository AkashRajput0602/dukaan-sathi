import test from 'node:test';
import assert from 'node:assert/strict';
import { asDate, asInt, asObjectId, asString, requireObjectId } from '../src/services/queryParams.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { securityHeaders } from '../src/middleware/securityHeaders.js';

test('asString rejects operator objects and arrays (NoSQL injection shapes)', () => {
  assert.equal(asString({ $ne: 'x' }), '');
  assert.equal(asString(['a', 'b']), '');
  assert.equal(asString('  hello  '), 'hello');
  assert.equal(asString('x'.repeat(500), 60).length, 60);
});

test('asObjectId accepts only 24-hex strings', () => {
  assert.equal(asObjectId('507f1f77bcf86cd799439011'), '507f1f77bcf86cd799439011');
  assert.equal(asObjectId({ $ne: '507f1f77bcf86cd799439011' }), null);
  assert.equal(asObjectId('not-an-id'), null);
  assert.equal(asObjectId(undefined), null);
  assert.throws(() => requireObjectId('nope'), (e) => e.status === 400 && e.code === 'BAD_ID');
});

test('asDate and asInt coerce safely', () => {
  assert.equal(asDate('garbage'), null);
  assert.equal(asDate({ $gt: '2020-01-01' }), null);
  assert.ok(asDate('2026-01-15') instanceof Date);
  assert.equal(asInt({ $gt: 1 }, 100), 100);
  assert.equal(asInt('25', 100), 25);
  assert.equal(asInt('abc', 7), 7);
});

const fakeRes = () => {
  const r = { headers: {}, statusCode: 200, body: null };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
};

test('rate limiter allows up to max then returns 429 with Retry-After, per client key', () => {
  const lim = createRateLimiter({ windowMs: 60000, max: 3 });
  let passed = 0;
  const next = () => { passed += 1; };
  const a = { ip: '1.1.1.1' }, b = { ip: '2.2.2.2' };
  for (let i = 0; i < 3; i++) lim(a, fakeRes(), next);
  assert.equal(passed, 3);
  const blocked = fakeRes();
  lim(a, blocked, next);
  assert.equal(passed, 3);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.error, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['Retry-After']) >= 1);
  lim(b, fakeRes(), next); // a different client is unaffected
  assert.equal(passed, 4);
  lim._stop();
});

test('security headers are set and request continues', () => {
  const res = fakeRes();
  let called = false;
  securityHeaders({}, res, () => { called = true; });
  assert.ok(called);
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(res.headers['X-Frame-Options'], 'DENY');
  assert.equal(res.headers['Cache-Control'], 'no-store');
});
