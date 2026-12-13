import InventoryMovement from '../models/InventoryMovement.js';
import { Product, ProductBarcode } from '../models/Product.js';
import { HttpError } from '../middleware/errorHandler.js';
import { addBarcode, createProduct, lookupExternal, requireBarcode, updateProduct } from '../services/products.js';
import { recordEntry } from '../services/ledger.js';
import { stockView } from '../services/reports.js';
import { asInt, asString, requireObjectId } from '../services/queryParams.js';
import { CATALOGUE, CATEGORIES, displayName } from '../domain/catalogue.js';
import { matchProduct, phonetic, simplify } from '../domain/productMatch.js';

const withBarcodes = async (business, products) => {
  const businessId = business._id;
  const rows = await ProductBarcode.find({ businessId, productId: { $in: products.map((p) => p._id) } }).lean();
  return products.map((p) => ({ ...p, displayName: displayName(p, business.language), barcodes: rows.filter((r) => String(r.productId) === String(p._id)).map((r) => ({ barcode: r.barcode, type: r.barcodeType, source: r.source })) }));
};

export async function list(req, res) {
  let items = await stockView(req.business);
  const q = asString(req.query.q, 60), category = asString(req.query.category, 40), status = asString(req.query.status, 10);
  if (category) items = items.filter((p) => p.category === category);
  if (status === 'low') items = items.filter((p) => p.status !== 'ok'); else if (status) items = items.filter((p) => p.status === status);
  if (q) {
    const code = /^\d{6,}$/.test(q) ? await ProductBarcode.find({ businessId: req.business._id, barcode: { $regex: `^0?${q}` } }).distinct('productId') : [];
    const key = simplify(q), ph = phonetic(q), best = matchProduct(q, items);
    const near = new Set([best.product, ...best.candidates].filter(Boolean).map((p) => String(p._id)));
    items = items.filter((p) => near.has(String(p._id)) || code.some((c) => String(c) === String(p._id)) || [p.name, p.brand, ...p.aliases].some((n) => n && (simplify(n).includes(key) || (ph && phonetic(n).startsWith(ph)))));
  }
  res.json({ items: await withBarcodes(req.business, items), categories: CATEGORIES });
}

export async function create(req, res) {
  const p = await createProduct(req.business._id, req.body);
  res.status(201).json({ product: (await withBarcodes(req.business, [p.toObject()]))[0] });
}

async function one(req) {
  const id = requireObjectId(req.params.id, 'product');
  const p = (await stockView(req.business)).find((x) => String(x._id) === id) ?? await Product.findOne({ _id: id, businessId: req.business._id }).lean();
  if (!p) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  return p;
}
export async function detail(req, res) { res.json({ product: (await withBarcodes(req.business, [await one(req)]))[0] }); }
export async function update(req, res) { const p = await updateProduct(req.business._id, requireObjectId(req.params.id, 'product'), req.body ?? {}); res.json({ product: (await withBarcodes(req.business, [p.toObject()]))[0] }); }
export async function history(req, res) {
  const filter = { businessId: req.business._id, productId: requireObjectId(req.params.id, 'product') };
  const items = await InventoryMovement.find(filter).sort({ date: -1, createdAt: -1 }).limit(Math.min(asInt(req.query.limit, 50), 200)).lean();
  res.json({ items });
}
export async function linkBarcode(req, res) { res.status(201).json({ barcode: await addBarcode(req.business._id, requireObjectId(req.params.id, 'product'), req.body) }); }

/** Known product, or an untrusted suggestion, or neither. Never creates anything by itself. */
export async function lookupBarcode(req, res) {
  const b = requireBarcode(req.params.code, asString(req.query.format, 20));
  const row = await ProductBarcode.findOne({ businessId: req.business._id, barcode: b.code }).lean();
  if (row) {
    const product = (await stockView(req.business)).find((p) => String(p._id) === String(row.productId));
    if (product) return res.json({ barcode: b.code, barcodeType: b.type, product: (await withBarcodes(req.business, [product]))[0], suggestion: null });
  }
  res.json({ barcode: b.code, barcodeType: b.type, product: null, suggestion: req.business.externalLookup ? await lookupExternal(b.code) : null });
}

/** Common loose goods offered during onboarding. */
export const suggestions = (req, res) => res.json({ items: CATALOGUE.map((c) => ({ key: c.key, name: c.name, displayName: displayName({ catalogueKey: c.key, name: c.name }, req.business.language), category: c.category, baseUnit: c.baseUnit })) });

/** CSV rows already parsed by the client. Each row stands alone, so one bad line does not block the rest. */
export async function importRows(req, res) {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 500) : [];
  if (!rows.length) throw new HttpError(400, 'NO_ROWS', 'The file has no rows.');
  const results = [];
  for (const [i, r] of rows.entries()) {
    try {
      const p = await createProduct(req.business._id, { name: r.name, baseUnit: r.unit, category: r.category || undefined, brand: r.brand || undefined, sellingPrice: r.sellingPrice || null, reorderThreshold: r.reorderThreshold || 0, barcode: r.barcode || undefined });
      if (Number(r.quantity) > 0) await recordEntry(req.business, { type: 'opening_stock', items: [{ productId: p._id, quantity: r.quantity, unit: p.baseUnit, unitPrice: r.purchaseCost || null }] }, { force: true });
      results.push({ row: i + 1, ok: true });
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      results.push({ row: i + 1, ok: false, message: e.message });
    }
  }
  res.json({ created: results.filter((r) => r.ok).length, results });
}
