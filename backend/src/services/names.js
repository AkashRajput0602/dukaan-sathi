import { Product } from '../models/Product.js';
import { displayName } from '../domain/catalogue.js';

const LOCAL = ['hi', 'mr', 'kn'];
const plain = (v) => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/**
 * Adds `displayName` (the product's name in the shop's language) beside every product reference in a response.
 * Saved records keep the name they were entered with; only what is shown changes.
 */
export async function withDisplayNames(business, payload) {
  if (!LOCAL.includes(business.language)) return payload;
  const products = await Product.find({ businessId: business._id, catalogueKey: { $type: 'string' } }).select('name catalogueKey').lean();
  const names = new Map(products.map((p) => [String(p._id), displayName(p, business.language)]));
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!plain(v)) return v;
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    const name = names.get(String(v.productId ?? v._id));
    if (name && out.displayName === undefined) out.displayName = name;
    return out;
  };
  return walk(payload);
}
