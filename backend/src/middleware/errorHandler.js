export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function notFound(_req, res) {
  res.status(404).json({ error: 'NOT_FOUND', message: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code, message: err.message, ...err.extra });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'BAD_ID', message: 'Invalid identifier' });
  }
  if (err?.name === 'ValidationError') {
    return res.status(400).json({ error: 'VALIDATION', message: Object.values(err.errors).map((e) => e.message).join('; ') });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'BAD_JSON', message: 'Request body is not valid JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'TOO_LARGE', message: 'This recording or file is too large.' });
  }
  if (err?.code === 20 && /replica set/i.test(err.message)) {
    return res.status(503).json({ error: 'DB_NOT_REPLICA_SET', message: 'The database is not set up for safe saving. MongoDB must run as a replica set.' });
  }
  if (/Mongo|buffering|topology/i.test(err?.name + ' ' + err?.message)) {
    return res.status(503).json({ error: 'DB_ERROR', message: 'Database error. Please try again.' });
  }
  console.error('[error]', err);
  res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong on the server.' });
}
