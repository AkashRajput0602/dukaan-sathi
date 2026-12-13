/**
 * Coercion helpers for untrusted query-string values.
 * Express parses `?a[$ne]=x` into an object, so every value must be forced to a primitive
 * before it is used in a database filter. Pure functions, no dependencies.
 */
import { HttpError } from '../middleware/errorHandler.js';

/** Returns a trimmed string (max `max` chars) or '' if the value is missing or not a plain string. */
export const asString = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Returns the id as a string if it is a 24-hex ObjectId, otherwise null. */
export const asObjectId = (v) => (typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) ? v : null);

/** Returns a valid Date or null. */
export function asDate(v) {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Returns a finite integer, or `fallback` for anything else (including operator objects). */
export function asInt(v, fallback) {
  if (typeof v !== 'string' && typeof v !== 'number') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** Throws a 400 if the value is not a valid ObjectId string (use for route/body ids). */
export function requireObjectId(v, label = 'identifier') {
  const id = asObjectId(v);
  if (!id) throw new HttpError(400, 'BAD_ID', `Invalid ${label}`);
  return id;
}
