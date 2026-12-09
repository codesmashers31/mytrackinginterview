import mongoose from 'mongoose';

const batchSchema = new mongoose.Schema({
    batchId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    category: {
        type: String,
        enum: ['Frontend', 'Backend', 'Weekend'],
        required: true,
        default: 'Backend'
    },
    status: {
        type: String,
        enum: ['Active', 'Inactive', 'Completed'],
        default: 'Active'
    },
    description: {
        type: String,
        default: '',
        trim: true
    }
}, { timestamps: true });

batchSchema.index({ category: 1, status: 1 });

export default mongoose.model('Batch', batchSchema);
