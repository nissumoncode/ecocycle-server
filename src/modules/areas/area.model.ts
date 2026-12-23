import { Schema, model, type Document } from "mongoose";

export interface IArea extends Document {
  name: string;
  city: string;
  description?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const areaSchema = new Schema<IArea>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String },
  },
  { timestamps: true, versionKey: false }
);

areaSchema.index({ isActive: 1, city: 1, name: 1 });
areaSchema.index(
  { city: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

const Area = model<IArea>("Area", areaSchema);

export default Area;
