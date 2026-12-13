import mongoose from 'mongoose';

const { Mixed, ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema({
  businessId: { type: ObjectId, required: true },
  entityType: { type: String, required: true }, entityId: { type: ObjectId, required: true },
  operation: { type: String, required: true }, // create | correct | reverse | update | recost
  previousValue: { type: Mixed, default: null }, newValue: { type: Mixed, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ businessId: 1, entityId: 1, createdAt: -1 });
export default mongoose.model('AuditLog', schema);
