import { Schema, model, type Document } from "mongoose";
import { PAYMENT_STATUS } from "../../constants/index.js";

export interface IPayment extends Document {
  customerId: string;
  requestId: string;
  requestNumber: string;
  transactionId?: string;
  stripeCheckoutSessionId?: string;
  stripeCheckoutSessionHistory: string[];
  amount: number;
  currency: string;
  method?: string;
  gateway?: string;
  status: string;
  paidAt?: Date;
  gatewayReference?: string;
  checkoutAttempt: number;
  checkoutAttemptStartedAt?: Date;
  checkoutIdempotencyKey?: string;
  checkoutAmountInCents?: number;
  checkoutLockToken?: string;
  checkoutLockExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    customerId: { type: String, required: true, index: true },
    requestId: { type: String, required: true },
    requestNumber: { type: String, required: true, index: true },
    transactionId: { type: String, sparse: true, unique: true },
    stripeCheckoutSessionId: {
      type: String,
      sparse: true,
      unique: true,
    },
    stripeCheckoutSessionHistory: {
      type: [String],
      default: [],
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD", uppercase: true },
    method: { type: String },
    gateway: { type: String },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.UNPAID,
      index: true,
    },
    paidAt: { type: Date },
    gatewayReference: { type: String },
    checkoutAttempt: { type: Number, default: 0, min: 0 },
    checkoutAttemptStartedAt: { type: Date },
    checkoutIdempotencyKey: { type: String },
    checkoutAmountInCents: { type: Number, min: 1 },
    checkoutLockToken: { type: String },
    checkoutLockExpiresAt: { type: Date },
  },
  { timestamps: true, versionKey: false }
);

paymentSchema.index({ customerId: 1, createdAt: -1 });
paymentSchema.index({ requestId: 1 }, { unique: true });

const Payment = model<IPayment>("Payment", paymentSchema);

export default Payment;