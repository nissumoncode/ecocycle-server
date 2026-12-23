import { Schema, model, type Document } from "mongoose";

export interface IRecyclingCenter extends Document {
  name: string;
  address: string;
  city: string;
  phone?: string;
  email?: string;
  notes?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const recyclingCenterSchema = new Schema<IRecyclingCenter>(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    address: { type: String, required: true, trim: true, maxlength: 400 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 40 },
    email: { type: String, trim: true, maxlength: 254 },
    notes: { type: String, trim: true, maxlength: 500 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String },
  },
  { timestamps: true, versionKey: false }
);

recyclingCenterSchema.index({ isActive: 1, city: 1, name: 1 });
recyclingCenterSchema.index(
  { city: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

const RecyclingCenter = model<IRecyclingCenter>(
  "RecyclingCenter",
  recyclingCenterSchema
);

export default RecyclingCenter;
