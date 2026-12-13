import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
export const User = mongoose.model('User', new mongoose.Schema({
  login: { type: String, required: true, unique: true }, // phone number or email, normalised
  passwordHash: { type: String, required: true, select: false },
  businessId: { type: ObjectId, ref: 'Business', required: true, index: true },
}, { timestamps: true }));

/** Only a hash of the token is stored, so a database leak does not expose live sessions. */
export const AuthSession = mongoose.model('AuthSession', new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: ObjectId, ref: 'User', required: true },
  businessId: { type: ObjectId, ref: 'Business', required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true }));
