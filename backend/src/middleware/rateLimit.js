/** Small in-memory fixed-window rate limiter (no dependency). Suitable for a single Node process. */
export function createRateLimiter({ windowMs = 60000, max = 60, message = 'Too many requests. Please wait a moment and try again.', keyFn } = {}) {
  const hits = new Map(); // key -> { count, resetAt }
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs);
  sweep.unref?.(); // never keep the process alive just for cleanup

  const limiter = (req, res, next) => {
    const key = keyFn ? keyFn(req) : req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let e = hits.get(key);
    if (!e || e.resetAt <= now) { e = { count: 0, resetAt: now + windowMs }; hits.set(key, e); }
    e.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - e.count)));
    if (e.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((e.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'RATE_LIMITED', message });
    }
    return next();
  };
  limiter._stop = () => clearInterval(sweep);
  return limiter;
}
