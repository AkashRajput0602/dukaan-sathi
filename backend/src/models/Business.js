import mongoose from 'mongoose';

export default mongoose.model('Business', new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  ownerName: { type: String, trim: true, maxlength: 80, default: '' },
  category: { type: String, trim: true, maxlength: 40, default: 'Kirana' },
  language: { type: String, default: 'hi' },
  currency: { type: String, default: 'INR' },
  timezone: { type: String, default: 'Asia/Kolkata' },
  onboarded: { type: Boolean, default: false },
  externalLookup: { type: Boolean, default: true }, // may ask Open Food Facts about unknown barcodes
}, { timestamps: true }));
