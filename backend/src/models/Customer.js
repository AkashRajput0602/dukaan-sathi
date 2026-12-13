import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    nameKey: { type: String, required: true }, // lowercase, for case-insensitive uniqueness
    phone: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { timestamps: true }
);
customerSchema.index({ businessId: 1, nameKey: 1 }, { unique: true });

export const normalizeName = (n) => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();

export default mongoose.model('Customer', customerSchema);
