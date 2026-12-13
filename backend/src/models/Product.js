import mongoose from 'mongoose';
import { UNIT_NAMES } from '../domain/units.js';

const { ObjectId } = mongoose.Schema.Types;
const productSchema = new mongoose.Schema({
  businessId: { type: ObjectId, ref: 'Business', required: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  nameKey: { type: String, required: true },
  aliases: { type: [String], default: [] },
  catalogueKey: { type: String, default: null },
  category: { type: String, default: 'Other', maxlength: 40 },
  brand: { type: String, default: '', maxlength: 80 },
  baseUnit: { type: String, enum: UNIT_NAMES, required: true },
  packaging: { type: [new mongoose.Schema({ unit: { type: String, enum: UNIT_NAMES }, quantity: { type: Number, min: 0.001 } }, { _id: false })], default: [] },
  packDescription: { type: String, default: '', maxlength: 120 },
  imageUrl: { type: String, default: '', maxlength: 500 },
  sellingPrice: { type: Number, default: null, min: 0 },
  reorderThreshold: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
  // Projection maintained only by services/ledger.js. Never write these fields anywhere else.
  stock: {
    qty: { type: Number, default: 0 }, value: { type: Number, default: 0 },
    knownQty: { type: Number, default: 0 }, avgCost: { type: Number, default: null },
  },
  stockVersion: { type: Number, default: 0 },
}, { timestamps: true });
productSchema.index({ businessId: 1, nameKey: 1 }, { unique: true });
productSchema.index({ businessId: 1, updatedAt: -1 });
productSchema.index({ businessId: 1, active: 1, name: 1 });
export const Product = mongoose.model('Product', productSchema);

const barcodeSchema = new mongoose.Schema({
  businessId: { type: ObjectId, ref: 'Business', required: true },
  productId: { type: ObjectId, ref: 'Product', required: true, index: true },
  barcode: { type: String, required: true },
  barcodeType: { type: String, default: 'EAN_13' },
  packagingDescription: { type: String, default: '' },
  externalProductId: { type: String, default: '' },
  source: { type: String, enum: ['owner', 'open_food_facts', 'seed'], default: 'owner' },
  verificationStatus: { type: String, enum: ['confirmed', 'unverified'], default: 'confirmed' },
}, { timestamps: true });
barcodeSchema.index({ businessId: 1, barcode: 1 }, { unique: true });
export const ProductBarcode = mongoose.model('ProductBarcode', barcodeSchema);
