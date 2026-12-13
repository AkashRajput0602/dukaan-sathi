import mongoose from 'mongoose';
import { UNIT_NAMES } from '../domain/units.js';

const { ObjectId } = mongoose.Schema.Types;

// sale / credit (sale on udhaar) / expense / payment_received come from VoiceLedger; the rest are inventory operations.
export const STOCK_IN = ['purchase', 'opening_stock'];
export const TYPES = ['sale', 'credit', 'purchase', 'expense', 'payment_received', 'opening_stock', 'adjustment', 'damaged', 'expired'];
export const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Salary', 'Transportation', 'Maintenance', 'Packaging', 'Phone/internet', 'Other'];
export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'bank', 'credit'];

const itemSchema = new mongoose.Schema({
  productId: { type: ObjectId, ref: 'Product', required: true },
  productName: String, category: String,
  quantity: { type: Number, required: true }, unit: { type: String, enum: UNIT_NAMES, required: true }, // as spoken or typed
  baseQuantity: { type: Number, required: true }, baseUnit: String, // converted; negative only for count-down adjustments
  unitPrice: { type: Number, default: null }, totalAmount: { type: Number, default: null },
  priceBasis: { type: String, enum: ['unit', 'total', null], default: null },
  // Derived by the costing replay: cost of goods for outgoing stock.
  unitCost: { type: Number, default: null }, cogs: { type: Number, default: null },
  costStatus: { type: String, enum: ['actual', 'estimated', 'unknown', null], default: null },
}, { _id: false });

const transactionSchema = new mongoose.Schema(
  {
    businessId: { type: ObjectId, ref: 'Business', required: true },
    type: { type: String, enum: TYPES, required: true },
    amount: { type: Number, default: null, min: 0, max: 100000000 }, // null = price unknown
    items: { type: [itemSchema], default: [] },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    expenseCategory: { type: String, enum: [...EXPENSE_CATEGORIES, null], default: null },
    supplier: { type: String, trim: true, maxlength: 80, default: '' },
    paymentMethod: { type: String, enum: [...PAYMENT_METHODS, null], default: null },
    customerId: { type: ObjectId, ref: 'Customer', default: null, index: true },
    customerName: { type: String, trim: true, maxlength: 80, default: '' },
    date: { type: Date, required: true },
    orderSeq: { type: Date, default: Date.now }, // tie-break for equal dates; a correction inherits the original's place
    status: { type: String, enum: ['confirmed', 'corrected', 'reversed'], default: 'confirmed' },
    correctsId: { type: ObjectId, ref: 'Transaction', default: null },
    correctedById: { type: ObjectId, ref: 'Transaction', default: null },
    language: { type: String, default: 'en' },
    source: { type: String, enum: ['voice', 'typed', 'scan', 'manual', 'demo'], default: 'manual' },
    isDemo: { type: Boolean, default: false },
    idempotencyKey: { type: String },
  },
  { timestamps: true }
);
transactionSchema.index({ businessId: 1, updatedAt: -1 });
transactionSchema.index({ businessId: 1, status: 1, date: -1 });
transactionSchema.index({ businessId: 1, 'items.productId': 1, date: -1 });
transactionSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

export default mongoose.model('Transaction', transactionSchema);
