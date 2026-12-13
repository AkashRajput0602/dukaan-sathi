import { t } from '../i18n/translate.js';

let currency = 'INR', zone = 'Asia/Kolkata', fmts = {};
export function configureFormat(b) { currency = b?.currency || 'INR'; zone = b?.timezone || 'Asia/Kolkata'; fmts = {}; }
const nf = (key, o) => (fmts[key] ??= new Intl.NumberFormat('en-IN', o));
export const money = (n) => (n == null ? '—' : nf('money', { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' }).format(Number(n) || 0));
export const compactMoney = (n) => nf('compact', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const num = (n) => nf('num', { maximumFractionDigits: 3 }).format(Number(n) || 0);
export const qty = (n, unit) => `${num(n)} ${unit ? t(unit) : ''}`.trim();

const LOCALES = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN', pa: 'pa-IN' };
const loc = (l) => `${LOCALES[l] || 'en-IN'}-u-nu-latn`;
export const fmtDate = (d, l = 'en') => new Date(d).toLocaleDateString(loc(l), { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone });
export const fmtTime = (d, l = 'en') => new Date(d).toLocaleTimeString(loc(l), { hour: '2-digit', minute: '2-digit', timeZone: zone });
/** key is YYYY-MM-DD, or YYYY-MM for monthly buckets. */
export const fmtDay = (key, l = 'en') => new Date(`${key.length === 7 ? key + '-01' : key}T00:00:00Z`).toLocaleDateString(loc(l), { ...(key.length === 7 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }), timeZone: 'UTC' });
/** The shop's calendar day, wherever this browser is. */
export const dayOf = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(d));
export const newKey = () => (crypto?.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`);

const csvCell = (v) => { const s = String(v ?? ''); const safe = /^[=+@\t\r]|^-(?!\d)/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; }; // a leading quote stops spreadsheet formulas
export function downloadCsv(name, header, rows) {
  const blob = new Blob(['﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function parseCsv(text) {
  const rows = [[]]; let cell = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}
