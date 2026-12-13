import express, { Router } from 'express';
import { dbReady, dbTransactional } from '../config/db.js';
import { requireDb } from '../middleware/requireDb.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../services/auth.js';
import { insights, inventoryReport, periodReport } from '../services/reports.js';
import { withDisplayNames } from '../services/names.js';
import { clearDemo, seedDemo } from '../services/demo.js';
import { providerStatus } from '../providers/index.js';
import { LANGUAGES } from '../providers/languages.js';
import * as account from '../controllers/accountController.js';
import * as products from '../controllers/productController.js';
import * as tx from '../controllers/transactionController.js';
import * as cust from '../controllers/customerController.js';
import * as assistant from '../controllers/assistantController.js';

// Express 4 does not catch rejected promises on its own.
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const router = Router();

router.get('/health', (_req, res) => res.json({ status: 'ok', db: dbReady() ? 'connected' : 'connecting', transactions: dbTransactional() }));
router.get('/config', (_req, res) => res.json({ dbConnected: dbReady(), dbTransactional: dbTransactional(), providers: providerStatus(), languages: LANGUAGES }));

router.use(requireDb);
const guessLimit = createRateLimiter({ windowMs: 15 * 60000, max: 20, message: 'Too many sign-in attempts. Please wait 15 minutes.' });
router.post('/auth/register', guessLimit, h(account.registerOwner));
router.post('/auth/login', guessLimit, h(account.login));

router.use(h(requireAuth)); // everything below is limited to the signed-in owner's business
router.post('/auth/logout', h(account.logout));
router.get('/me', account.me);
router.patch('/business', h(account.updateBusiness));
router.get('/changes', h(account.changes));

router.get('/products', h(products.list));
router.post('/products', h(products.create));
router.get('/products/suggestions', products.suggestions);
router.post('/products/import', express.json({ limit: '1mb' }), h(products.importRows));
router.get('/products/:id', h(products.detail));
router.patch('/products/:id', h(products.update));
router.get('/products/:id/history', h(products.history));
router.post('/products/:id/barcodes', h(products.linkBarcode));
router.get('/barcodes/:code', h(products.lookupBarcode));

router.get('/transactions', h(tx.list));
router.post('/transactions', h(tx.create));
router.get('/transactions/:id', h(tx.detail));
router.post('/transactions/:id/correct', h(tx.correct));
router.post('/transactions/:id/reverse', h(tx.reverse));

router.get('/customers', h(cust.list));
router.post('/customers', h(cust.create));
router.get('/customers/:id', h(cust.detail));
router.delete('/customers/:id', h(cust.remove));

router.get('/reports/period', h(async (req, res) => res.json(await withDisplayNames(req.business, await periodReport(req.business, req.query)))));
router.get('/reports/inventory', h(async (req, res) => res.json(await withDisplayNames(req.business, await inventoryReport(req.business)))));
router.get('/insights', h(async (req, res) => res.json({ items: await withDisplayNames(req.business, await insights(req.business)) })));

const voiceLimit = createRateLimiter({ windowMs: 60000, max: 40, keyFn: (req) => String(req.business._id), message: 'Too many voice requests. Please wait a minute.' });
router.use('/assistant', voiceLimit);
router.post('/assistant/text', h(assistant.text));
router.post('/assistant/audio', express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '3mb' }), h(assistant.audio));
router.post('/assistant/confirm', h(assistant.confirm));
router.post('/assistant/choose', h(assistant.choose));
router.post('/assistant/cancel', h(assistant.cancel));
router.post('/assistant/active-product', h(assistant.activeProduct));
router.post('/assistant/speak', h(assistant.speak));

router.post('/demo', h(async (req, res) => res.status(201).json(await seedDemo(req.business))));
router.delete('/demo', h(async (req, res) => res.json(await clearDemo(req.business))));

export default router;
