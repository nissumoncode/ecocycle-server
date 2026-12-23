import { Schema, model, type Document } from "mongoose";

export const NOTIFICATION_TYPES = {
  REQUEST_UPDATE: "REQUEST_UPDATE",
  PAYMENT_SUCCESS: "PAYMENT_SUCCESS",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  GENERAL: "GENERAL",
} as const;

export interface INotification extends Document {
  recipientId: string;
  recipientRole: string;
  title: string;
  message: string;
  type: string;
  link?: string;
  deduplicationKey?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientId: { type: String, required: true, index: true },
    recipientRole: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 1000 },
    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      default: NOTIFICATION_TYPES.GENERAL,
    },
    link: { type: String },
    deduplicationKey: { type: String, sparse: true, unique: true },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
  },
  { timestamps: true, versionKey: false }
);

notificationSchema.index({
  recipientId: 1,
  recipientRole: 1,
  createdAt: -1,
});

notificationSchema.index({
  recipientId: 1,
  recipientRole: 1,
  isRead: 1,
});

const Notification = model<INotification>(
  "Notification",
  notificationSchema
);

export default Notification;