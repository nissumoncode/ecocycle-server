import { Schema, model, type Document } from "mongoose";
import { PROCESSING_STATUS } from "../../constants/index.js";

export interface IRecycling extends Document {
  requestId: string;
  requestNumber: string;
  customerId: string;
  operatorId: string;

  categoryId: string;
  categoryName: string;
  actualWeight: number;
  recyclableWeight: number;
  nonRecyclableWeight: number;

  recyclingCenterId?: string;
  recyclingCenterName?: string;
  notes?: string;

  status: string;
  processedBy?: string;
  processedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const recyclingSchema = new Schema<IRecycling>(
  {
    requestId: { type: String, required: true, index: true },
    requestNumber: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    operatorId: { type: String, required: true, index: true },

    categoryId: { type: String, required: true },
    categoryName: { type: String, required: true },

    actualWeight: { type: Number, required: true, min: 0 },
    recyclableWeight: { type: Number, required: true, min: 0 },
    nonRecyclableWeight: { type: Number, required: true, min: 0 },

    recyclingCenterId: { type: String },
    recyclingCenterName: { type: String },
    notes: { type: String, trim: true, maxlength: 1000 },

    status: {
      type: String,
      enum: Object.values(PROCESSING_STATUS),
      default: PROCESSING_STATUS.PENDING,
      index: true,
    },

    processedBy: { type: String },
    processedAt: { type: Date },
  },
  { timestamps: true, versionKey: false }
);

recyclingSchema.index(
  { requestId: 1, categoryId: 1 },
  { unique: true }
);

recyclingSchema.index({ customerId: 1, createdAt: -1 });
recyclingSchema.index({ operatorId: 1, status: 1 });

const Recycling = model<IRecycling>("Recycling", recyclingSchema);

export default Recycling;
