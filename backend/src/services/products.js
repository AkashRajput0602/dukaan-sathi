import AuditLog from '../models/AuditLog.js';
import InventoryMovement from '../models/InventoryMovement.js';
import { Product, ProductBarcode } from '../models/Product.js';
import { atomically } from '../config/db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { CATALOGUE, catalogueByKey } from '../domain/catalogue.js';
import { simplify } from '../domain/productMatch.js';
import { normalizeUnit, UNITS } from '../domain/units.js';
import { parseBarcode } from '../domain/barcode.js';

const fail = (status, code, message, extra) => { throw new HttpError(status, code, message, extra); };
const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const positive = (v, label) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10000000) fail(400, 'NUMBER_INVALID', `${label} must be zero or more.`);
  return n;
};
const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u ?? '')) ? String(u).slice(0, 500) : '');

const BARCODE_ERRORS = {
  EMPTY: 'No barcode was read.', BAD_CHECK_DIGIT: 'This barcode was misread. Please scan it again.',
  UNSUPPORTED_QR: 'This QR code is not a product code.', UNSUPPORTED: 'This code type is not supported.',
};
export function requireBarcode(raw, format) {
  const b = parseBarcode(raw, format);
  if (b.error) fail(400, b.error, BARCODE_ERRORS[b.error]);
  return b;
}

/** Validates product fields. `partial` allows a patch with only the changed fields. */
export function normalizeProduct(b, { partial = false } = {}) {
  const out = {};
  const has = (k) => b?.[k] !== undefined;
  if (!partial || has('name')) {
    out.name = text(b?.name, 120);
    out.nameKey = simplify(out.name);
    if (!out.nameKey) fail(400, 'NAME_REQUIRED', 'Product name is required.');
  }
  if (!partial || has('baseUnit')) {
    out.baseUnit = UNITS[b?.baseUnit] ? b.baseUnit : normalizeUnit(b?.baseUnit);
    if (!out.baseUnit) fail(400, 'UNIT_INVALID', 'Choose a unit such as kg, litre, packet or piece.');
  }
  if (has('aliases')) out.aliases = [...new Set((Array.isArray(b.aliases) ? b.aliases : String(b.aliases).split(',')).map((a) => text(a, 60)).filter(Boolean))].slice(0, 40);
  if (has('category')) out.category = text(b.category, 40) || 'Other';
  if (has('brand')) out.brand = text(b.brand, 80);
  if (has('packDescription')) out.packDescription = text(b.packDescription, 120);
  if (has('imageUrl')) out.imageUrl = safeUrl(b.imageUrl);
  if (has('sellingPrice')) out.sellingPrice = positive(b.sellingPrice, 'Selling price');
  if (has('reorderThreshold')) out.reorderThreshold = positive(b.reorderThreshold, 'Low-stock level') ?? 0;
  if (has('active')) out.active = b.active === true;
  if (has('packaging')) {
    out.packaging = (Array.isArray(b.packaging) ? b.packaging : []).slice(0, 6).map((p) => ({ unit: UNITS[p?.unit] ? p.unit : normalizeUnit(p?.unit), quantity: Number(p?.quantity) }));
    if (out.packaging.some((p) => !p.unit || !(p.quantity > 0))) fail(400, 'PACKAGING_INVALID', 'Each pack size needs a unit and a quantity.');
  }
  return out;
}

/** Creates a product inside a running transaction. reuse = return the existing product of the same name. */
export async function createProductIn(businessId, input, session, { reuse = false } = {}) {
  const data = normalizeProduct(input);
  const staple = catalogueByKey(input.catalogueKey) ?? (data.brand ? null : CATALOGUE.find((c) => simplify(c.name) === data.nameKey));
  const existing = await Product.findOne({ businessId, nameKey: data.nameKey }).session(session);
  if (existing) {
    if (reuse && existing.active) return existing;
    fail(409, 'PRODUCT_EXISTS', `${existing.name} already exists${existing.active ? '' : ' but is archived'}.`, { productId: existing._id });
  }
  const aliases = [...new Set([...(data.aliases ?? []), ...(staple?.aliases ?? [])])].filter((a) => simplify(a) !== data.nameKey);
  const [product] = await Product.create([{ ...data, businessId, aliases, catalogueKey: staple?.key ?? null, category: data.category || staple?.category || 'Other' }], { session });
  if (input.barcode) await linkBarcode(businessId, product._id, input, session);
  return product;
}

async function linkBarcode(businessId, productId, { barcode, barcodeFormat, barcodeSource, packDescription }, session) {
  const b = requireBarcode(barcode, barcodeFormat);
  const taken = await ProductBarcode.findOne({ businessId, barcode: b.code }).session(session);
  if (taken) {
    if (String(taken.productId) === String(productId)) return taken;
    fail(409, 'BARCODE_IN_USE', 'This barcode already belongs to another product.', { productId: taken.productId });
  }
  const source = ['open_food_facts', 'seed'].includes(barcodeSource) ? barcodeSource : 'owner';
  const [row] = await ProductBarcode.create([{
    businessId, productId, barcode: b.code, barcodeType: b.type, packagingDescription: text(packDescription, 120), source,
    externalProductId: source === 'open_food_facts' ? b.code : '', verificationStatus: 'confirmed', // the owner reviewed these details before saving
  }], { session });
  return row;
}

export const createProduct = (businessId, input) => atomically((s) => createProductIn(businessId, input ?? {}, s));
export const addBarcode = (businessId, productId, input) => atomically(async (s) => {
  if (!(await Product.exists({ _id: productId, businessId }).session(s))) fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  return linkBarcode(businessId, productId, input ?? {}, s);
});

export async function updateProduct(businessId, id, patch) {
  const data = normalizeProduct(patch, { partial: true });
  return atomically(async (session) => {
    const p = await Product.findOne({ _id: id, businessId }).session(session);
    if (!p) fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    if (data.baseUnit && data.baseUnit !== p.baseUnit && await InventoryMovement.exists({ businessId, productId: id }).session(session)) {
      fail(409, 'UNIT_LOCKED', 'The unit cannot change once stock has been recorded. Create a new product instead.');
    }
    if (data.nameKey && data.nameKey !== p.nameKey && await Product.exists({ businessId, nameKey: data.nameKey, _id: { $ne: id } }).session(session)) fail(409, 'PRODUCT_EXISTS', `${data.name} already exists.`);
    if (data.active === false && p.stock.qty > 0) fail(409, 'STOCK_REMAINS', `${p.name} still has stock. Set it to zero before archiving.`);
    const before = Object.fromEntries(Object.keys(data).map((k) => [k, p.get(k)]));
    p.set(data);
    await p.save({ session });
    await AuditLog.create([{ businessId, entityType: 'Product', entityId: p._id, operation: 'update', previousValue: before, newValue: data }], { session });
    return p;
  });
}

/** Optional lookup of an unknown barcode. Everything returned is an untrusted suggestion the owner must review. */
export async function lookupExternal(code) {
  if (!/^\d{8,14}$/.test(code)) return null;
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,quantity,image_front_small_url,categories_tags`, {
      headers: { 'user-agent': 'DukaanSaathi/1.0' }, signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const p = (await res.json())?.product;
    const name = text(p?.product_name, 100);
    if (!name) return null;
    const tags = (p.categories_tags ?? []).filter((x) => !/foods-and-beverages/.test(x)).join(' '); // that tag covers nearly all food
    const category = /snack|biscuit|noodle|chocolate/.test(tags) ? 'Snacks' : /beverage|drink|\bteas?\b|coffee/.test(tags) ? 'Beverages' : /dairies|milk/.test(tags) ? 'Dairy' : 'Other';
    return { name, brand: text(String(p.brands ?? '').split(',')[0], 80), packDescription: text(p.quantity, 60), imageUrl: safeUrl(p.image_front_small_url), category, baseUnit: 'packet', source: 'open_food_facts' };
  } catch {
    return null; // a slow or missing catalogue must never block scanning
  }
}
