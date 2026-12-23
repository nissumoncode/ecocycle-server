import { Schema, model, type Document } from "mongoose";
import {
  REQUEST_STATUS,
  PAYMENT_STATUS,
} from "../../constants/index.js";

const requestCategorySchema = new Schema(
  {
    categoryId: { type: String, required: true },
    categoryName: { type: String, required: true },
    estimatedWeight: { type: Number, required: true, min: 0.01 },
    actualWeight: { type: Number, min: 0 },
    description: { type: String, maxlength: 1000 },
    imageUrl: { type: String },
    unitPrice: { type: Number, required: true, min: 0 },
    estimatedFee: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const timelineSchema = new Schema(
  {
    status: { type: String, required: true },
    note: { type: String, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

export interface ICollectionRequest extends Document {
  requestNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;

  categories: Array<{
    categoryId: string;
    categoryName: string;
    estimatedWeight: number;
    actualWeight?: number;
    description?: string;
    imageUrl?: string;
    unitPrice: number;
    estimatedFee: number;
  }>;

  pickupAddress: string;
  city: string;
  areaId: string;
  areaName: string;
  preferredDate: Date;
  timeSlot: string;
  instructions?: string;

  status: string;
  paymentStatus: string;
  estimatedTotalFee: number;

  scheduledPickupDate?: Date;
  scheduledPickupTime?: string;

  collectionDate?: Date;
  collectionProofImage?: string;

  actualWeight?: number | null;
  finalFee?: number | null;

  assignedOperatorId?: string;
  assignedOperatorName?: string;

  operatorNotes?: string;
  rejectionReason?: string;
  recyclingSummary?: string;

  timeline: Array<{
    status: string;
    note?: string;
    createdAt: Date;
  }>;

  createdAt: Date;
  updatedAt: Date;
}

const collectionRequestSchema = new Schema<ICollectionRequest>(
  {
    requestNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String },

    categories: { type: [requestCategorySchema], required: true },

    pickupAddress: { type: String, required: true, maxlength: 500 },
    city: { type: String, required: true, maxlength: 100 },
    areaId: { type: String, required: true },
    areaName: { type: String, required: true },

    preferredDate: { type: Date, required: true },
    timeSlot: { type: String, required: true },
    instructions: { type: String, maxlength: 1000 },

    status: {
      type: String,
      enum: Object.values(REQUEST_STATUS),
      default: REQUEST_STATUS.REQUESTED,
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.UNPAID,
      index: true,
    },

    estimatedTotalFee: { type: Number, required: true, min: 0 },

    scheduledPickupDate: { type: Date },
    scheduledPickupTime: { type: String },

    collectionDate: { type: Date },
    collectionProofImage: { type: String },

    actualWeight: { type: Number, default: null, min: 0 },
    finalFee: { type: Number, default: null, min: 0 },

    assignedOperatorId: { type: String, index: true },
    assignedOperatorName: { type: String },

    operatorNotes: { type: String },
    rejectionReason: { type: String, maxlength: 1000 },
    recyclingSummary: { type: String },

    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

collectionRequestSchema.index({ customerId: 1, createdAt: -1 });
collectionRequestSchema.index({ assignedOperatorId: 1, createdAt: -1 });

const CollectionRequest = model<ICollectionRequest>(
  "CollectionRequest",
  collectionRequestSchema
);

export default CollectionRequest;
