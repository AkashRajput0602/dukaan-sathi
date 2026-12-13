/** Business-timezone day handling. All period maths works on local "YYYY-MM-DD" keys. */
const fmtCache = new Map();
const fmt = (tz) => {
  if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
  return fmtCache.get(tz);
};
const parts = (date, tz) => Object.fromEntries(fmt(tz).formatToParts(new Date(date)).map((p) => [p.type, p.value]));

export const isTimezone = (tz) => { try { fmt(tz); return true; } catch { return false; } };
export const dayKey = (date, tz) => { const p = parts(date, tz); return `${p.year}-${p.month}-${p.day}`; };
export const addDaysKey = (key, n) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** UTC instant of a local wall-clock time on a given day. */
export function localInstant(key, tz, hour = 0) {
  const guess = Date.parse(`${key}T${String(hour).padStart(2, '0')}:00:00Z`);
  const p = parts(guess, tz);
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(guess - (shown - guess));
}

/** Today keeps the real time (so entries stay in order); any other day is stored at local noon. */
export const dateForKey = (key, tz, now = new Date()) => (key === dayKey(now, tz) ? now : localInstant(key, tz, 12));

export const isDayKey = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDaysKey(v, 0) === v;

/** Resolves a named or custom range plus the equally long period just before it. Weeks start on Monday. */
export function resolveRange({ range = 'today', from, to }, tz, now = new Date()) {
  const today = dayKey(now, tz);
  let a = today, b = today;
  if (range === 'yesterday') a = b = addDaysKey(today, -1);
  else if (range === 'week') a = addDaysKey(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  else if (range === 'month') a = `${today.slice(0, 7)}-01`;
  else if (range === 'last30') a = addDaysKey(today, -29);
  else if (range === 'custom') { a = from; b = to; }
  const days = daysBetween(a, b) + 1;
  let pa = addDaysKey(a, -days), pb = addDaysKey(a, -1);
  if (range === 'week') { pa = addDaysKey(a, -7); pb = addDaysKey(pa, days - 1); } // same weekdays last week
  if (range === 'month') { // same days of last month
    pa = `${addDaysKey(a, -1).slice(0, 7)}-01`;
    const end = addDaysKey(pa, days - 1), last = addDaysKey(a, -1);
    pb = end > last ? last : end;
  }
  const span = (x, y) => ({ from: x, to: y, start: localInstant(x, tz), end: localInstant(addDaysKey(y, 1), tz) });
  return { range, days, current: span(a, b), previous: span(pa, pb) };
}
