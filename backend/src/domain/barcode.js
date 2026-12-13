/** Barcode validation. Payloads are untrusted: only known formats are parsed and nothing is ever opened or executed. */
export function gtinValid(code) {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** UPC-E (8 digits) -> UPC-A (12 digits). */
export function expandUpcE(c) {
  if (!/^[01]\d{7}$/.test(c)) return null;
  const [n, a, b, d, e, f, x, chk] = c;
  const body = '012'.includes(x) ? `${a}${b}${x}0000${d}${e}${f}` : x === '3' ? `${a}${b}${d}00000${e}${f}` : x === '4' ? `${a}${b}${d}${e}00000${f}` : `${a}${b}${d}${e}${f}0000${x}`;
  const out = `${n}${body}${chk}`;
  return gtinValid(out) ? out : null;
}

const canonicalGtin = (c) => (c.length === 12 ? `0${c}` : c.length === 14 && c[0] === '0' ? c.slice(1) : c);

/**
 * @returns { code, type } with UPC-A/UPC-E normalised to EAN-13 so one product is never stored twice, or { error }.
 */
export function parseBarcode(raw, format = '') {
  const value = String(raw ?? '').trim();
  const f = String(format).toUpperCase().replace(/[-\s]/g, '_');
  if (!value) return { error: 'EMPTY' };
  if (value.length > 200) return { error: 'UNSUPPORTED_QR' };
  if (f === 'UPC_E') {
    const a = expandUpcE(value);
    return a ? { code: canonicalGtin(a), type: 'UPC_E' } : { error: 'BAD_CHECK_DIGIT' };
  }
  if (/^\d+$/.test(value) && [8, 12, 13, 14].includes(value.length)) {
    if (gtinValid(value)) return { code: canonicalGtin(value), type: { 8: 'EAN_8', 12: 'UPC_A', 13: 'EAN_13', 14: 'GTIN_14' }[value.length] };
    if (f !== 'CODE_128') return { error: 'BAD_CHECK_DIGIT' };
  }
  const link = value.match(/^https?:\/\/[^/\s]+\/(?:[^?#\s]*\/)?01\/(\d{8,14})(?:[/?#]|$)/i); // GS1 Digital Link
  if (link) {
    const g = link[1].padStart(14, '0');
    return gtinValid(g) ? { code: canonicalGtin(g), type: 'QR' } : { error: 'BAD_CHECK_DIGIT' };
  }
  if (f === 'QR' || f === 'QR_CODE' || /[:/?#\s]/.test(value)) return { error: 'UNSUPPORTED_QR' };
  if (/^[A-Za-z0-9._-]{3,48}$/.test(value)) return { code: value.toUpperCase(), type: 'CODE_128' };
  return { error: 'UNSUPPORTED' };
}
