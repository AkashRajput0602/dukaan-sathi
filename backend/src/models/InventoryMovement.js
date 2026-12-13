import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
/** Append-only stock facts. A reversal adds an opposite row; both are marked voided so replay skips the pair. */
const schema = new mongoose.Schema({
  businessId: { type: ObjectId, ref: 'Business', required: true },
  productId: { type: ObjectId, ref: 'Product', required: true },
  transactionId: { type: ObjectId, ref: 'Transaction', required: true, index: true },
  itemIndex: { type: Number, default: 0 },
  movementType: { type: String, required: true }, // transaction type, or 'reversal'
  quantity: { type: Number, required: true }, // signed, base unit
  totalCost: { type: Number, default: null }, unitCost: { type: Number, default: null },
  date: { type: Date, required: true }, orderSeq: { type: Date, required: true },
  voided: { type: Boolean, default: false },
  reversesId: { type: ObjectId, default: null },
}, { timestamps: true });
schema.index({ businessId: 1, productId: 1, voided: 1, date: 1, orderSeq: 1 });
export default mongoose.model('InventoryMovement', schema);
