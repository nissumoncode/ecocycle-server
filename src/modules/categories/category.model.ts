import { Schema, model, type Document } from "mongoose";

export interface ICategory extends Document {
  name: string;
  description?: string;
  unitPrice: number;
  imageUrl?: string;
  imagePublicId?: string;
  examples: string[];
  isActive: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    unitPrice: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, trim: true },
    imagePublicId: { type: String, trim: true },
    examples: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: String },
  },
  { timestamps: true, versionKey: false }
);

categorySchema.index({ isActive: 1, name: 1 });
categorySchema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

const Category = model<ICategory>("Category", categorySchema);

export default Category;
