import { dbReady } from '../config/db.js';

export function requireDb(_req, res, next) {
  if (!dbReady()) {
    return res.status(503).json({
      error: 'DB_UNAVAILABLE',
      message: 'Database is not connected yet. Please wait a few seconds and try again.',
    });
  }
  next();
}
