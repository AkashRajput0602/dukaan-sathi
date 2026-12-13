import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { createRateLimiter } from './middleware/rateLimit.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(cors({ origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()) }));
  const small = express.json({ limit: '50kb' });
  app.use((req, res, next) => (req.path === '/api/products/import' ? next() : small(req, res, next))); // CSV import has its own larger limit
  app.use('/api', createRateLimiter({ windowMs: 60000, max: 300 }));
  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
