import mongoose from 'mongoose';

const { Mixed, ObjectId } = mongoose.Schema.Types;
/** Short-lived assistant state. Mongo deletes it (including recent messages) after expiresAt. */
const schema = new mongoose.Schema({
  businessId: { type: ObjectId, required: true, index: true },
  state: { type: String, enum: ['idle', 'awaiting_clarification', 'awaiting_confirmation'], default: 'idle' },
  activeProductId: { type: ObjectId, default: null }, // set by scanning; cleared on completion or cancel
  pending: { type: Mixed, default: null },
  pendingExpiresAt: { type: Date, default: null },
  language: { type: String, default: 'hi' }, // what the owner is speaking now
  chosenLanguage: { type: String, default: null }, // what the app asked for; a change here resets `language`
  messages: { type: [{ _id: false, role: String, text: String, at: Date }], default: [] },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true, minimize: false });
export default mongoose.model('ConversationSession', schema);
