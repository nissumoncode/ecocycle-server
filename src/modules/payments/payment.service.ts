import mongoose, { Types } from "mongoose";
import Payment from "./payment.model.js";
import CollectionRequest from "../requests/request.model.js";
import { ApiError } from "../../utils/ApiError.js";
import { REQUEST_STATUS, PAYMENT_STATUS } from "../../constants/index.js";
import { stripe } from "../../config/stripe.js";
import { env } from "../../config/env.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getCustomerPayments = async (
  customerId: string,
  search?: string
) => {
  const query: Record<string, unknown> = { customerId };

  if (search?.trim()) {
    query.requestNumber = {
      $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  }

  return Payment.find(query).sort({ createdAt: -1 }).lean();
};

export const getCustomerPaymentById = async (
  customerId: string,
  paymentId: string
) => {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(400, "Invalid payment ID.");
  }

  const payment = await Payment.findOne({
    _id: paymentId,
    customerId,
  }).lean();

  if (!payment) {
    throw new ApiError(404, "Payment record not found.");
  }

  return payment;
};

export const getAdminPayments = async (query: Record<string, unknown> = {}) => {
  const filter: Record<string, unknown> = {};

  if (
    typeof query.status === "string" &&
    query.status &&
    query.status !== "ALL"
  ) {
    if (
      !Object.values(PAYMENT_STATUS).includes(
        query.status as (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS]
      )
    ) {
      throw new ApiError(400, "Invalid payment status filter.");
    }
    filter.status = query.status;
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { requestNumber: regex },
      { transactionId: regex },
      { stripeCheckoutSessionId: regex },
    ];
  }

  const sortOrder = query.sort === "oldest" ? 1 : -1;
  const { page, limit, skip } = parsePagination(query, 20, 100);

  const [items, total, summaryAgg] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
    Payment.aggregate<{ totalPaid: number; paidCount: number }>([
      { $match: { status: PAYMENT_STATUS.PAID } },
      {
        $group: {
          _id: null,
          totalPaid: { $sum: "$amount" },
          paidCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  return {
    items,
    summary: {
      totalPaidAmount: Number((summaryAgg[0]?.totalPaid ?? 0).toFixed(2)),
      paidCount: summaryAgg[0]?.paidCount ?? 0,
    },
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const getAdminPaymentById = async (paymentId: string) => {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(400, "Invalid payment ID.");
  }

  const payment = await Payment.findById(paymentId).lean();

  if (!payment) {
    throw new ApiError(404, "Payment record not found.");
  }

  return payment;
};

export const getCustomerPaymentBySessionId = async (
  customerId: string,
  sessionId: string
) => {
  const payment = await Payment.findOne({
    customerId,
    stripeCheckoutSessionId: sessionId,
  }).lean();

  if (!payment) {
    throw new ApiError(404, "Payment record not found.");
  }

  return payment;
};

export const createCustomerCheckoutSession = async (
  customerId: string,
  requestId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    customerId,
  });

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  if (request.status !== REQUEST_STATUS.AWAITING_PAYMENT) {
    throw new ApiError(
      400,
      "Payment is only available for requests awaiting payment."
    );
  }

  if (
    request.finalFee === null ||
    request.finalFee === undefined ||
    !Number.isFinite(request.finalFee) ||
    request.finalFee <= 0
  ) {
    throw new ApiError(400, "A valid final collection fee is not available.");
  }

  if (request.paymentStatus === PAYMENT_STATUS.PAID) {
    throw new ApiError(409, "This collection request has already been paid.");
  }

  let payment = await Payment.findOne({
    requestId: String(request._id),
    customerId,
  });

  if (payment?.status === PAYMENT_STATUS.PAID) {
    throw new ApiError(409, "This collection request has already been paid.");
  }

  if (!payment) {
    try {
      payment = await Payment.create({
        customerId,
        requestId: String(request._id),
        requestNumber: request.requestNumber,
        amount: request.finalFee,
        currency: "USD",
        gateway: "Stripe",
        method: "CARD",
        status: PAYMENT_STATUS.UNPAID,
        checkoutAttempt: 0,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
      ) {
        payment = await Payment.findOne({
          requestId: String(request._id),
          customerId,
        });
      } else {
        throw error;
      }
    }
  }

  if (!payment) {
    throw new ApiError(500, "Unable to initialize payment record.");
  }

  const paymentId = String(payment._id);
  const lockToken = new Types.ObjectId().toString();
  const now = new Date();
  const lockExpiresAt = new Date(now.getTime() + 2 * 60 * 1000);

  // Atomically acquire the Checkout lock.
  // A pending attempt retains its attempt number so Stripe retries
  // can reuse the same idempotency key after an interrupted process.
  const lockedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      customerId,
      status: { $ne: PAYMENT_STATUS.PAID },
      $or: [
        { checkoutLockExpiresAt: { $exists: false } },
        { checkoutLockExpiresAt: null },
        { checkoutLockExpiresAt: { $lte: now } },
      ],
    },
    [
      {
        $set: {
          checkoutAttempt: {
            $cond: [
              {
                $in: [
                  "$status",
                  [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED],
                ],
              },
              {
                $add: [{ $ifNull: ["$checkoutAttempt", 0] }, 1],
              },
              { $ifNull: ["$checkoutAttempt", 0] },
            ],
          },
          checkoutLockToken: lockToken,
          checkoutLockExpiresAt: lockExpiresAt,
        },
      },
    ],
    { new: true, updatePipeline: true }
  );

  if (!lockedPayment) {
    throw new ApiError(
      409,
      "A payment session is already being created. Please try again shortly."
    );
  }

  let expiredSessionDetected = false;

  const releaseCheckoutLock = async () => {
    await Payment.updateOne(
      {
        _id: paymentId,
        customerId,
        checkoutLockToken: lockToken,
      },
      {
        $unset: {
          checkoutLockToken: 1,
          checkoutLockExpiresAt: 1,
        },
      }
    );
  };

  try {
    // Reuse an existing active Stripe Checkout Session.
    if (
      lockedPayment.status === PAYMENT_STATUS.PENDING &&
      lockedPayment.stripeCheckoutSessionId
    ) {
      const existingSession = await stripe.checkout.sessions.retrieve(
        lockedPayment.stripeCheckoutSessionId
      );

      if (existingSession.status === "open" && existingSession.url) {
        await releaseCheckoutLock();

        return {
          checkoutUrl: existingSession.url,
          sessionId: existingSession.id,
          paymentId,
        };
      }

      if (existingSession.status === "complete") {
        await releaseCheckoutLock();

        throw new ApiError(
          409,
          "This payment is being processed. Please wait for confirmation."
        );
      }

      if (existingSession.status === "expired") {
        const expiredPayment = await Payment.findOneAndUpdate(
          {
            _id: paymentId,
            customerId,
            checkoutLockToken: lockToken,
            status: { $ne: PAYMENT_STATUS.PAID },
          },
          {
            $set: { status: PAYMENT_STATUS.FAILED },
            $unset: { stripeCheckoutSessionId: 1 },
          },
          { new: true }
        );

        if (!expiredPayment) {
          throw new ApiError(
            409,
            "Payment state changed. Please retry shortly."
          );
        }

        expiredSessionDetected = true;
        lockedPayment.status = expiredPayment.status;
        lockedPayment.checkoutAttempt = expiredPayment.checkoutAttempt;
        lockedPayment.set("stripeCheckoutSessionId", undefined);
      }
    }

    // The authoritative amount is assigned inside the database transaction.
    let amountInCents = 0;
    let checkoutIdempotencyKey = '';

    // Persist both database states atomically before contacting Stripe.
    const dbSession = await mongoose.startSession();

    try {
      await dbSession.withTransaction(async () => {
        const currentRequest = await CollectionRequest.findOne({
          _id: requestId,
          customerId,
        }).session(dbSession);

        if (!currentRequest) {
          throw new ApiError(404, "Collection request not found.");
        }

        if (
          currentRequest.status !== REQUEST_STATUS.AWAITING_PAYMENT ||
          currentRequest.paymentStatus === PAYMENT_STATUS.PAID
        ) {
          throw new ApiError(
            409,
            "Collection request payment state has changed."
          );
        }

        const currentPayment = await Payment.findOne({
          _id: paymentId,
          customerId,
          checkoutLockToken: lockToken,
        }).session(dbSession);

        if (!currentPayment) {
          throw new ApiError(
            409,
            "Checkout lock expired. Please retry the payment."
          );
        }

        if (currentPayment.status === PAYMENT_STATUS.PAID) {
          throw new ApiError(409, "This collection request has already been paid.");
        }

        const finalFee = currentRequest.finalFee;

        if (
          typeof finalFee !== "number" ||
          !Number.isFinite(finalFee) ||
          finalFee <= 0
        ) {
          throw new ApiError(400, "The final collection fee is invalid.");
        }

        amountInCents = Math.round(finalFee * 100);

        if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
          throw new ApiError(400, "The final payment amount is invalid.");
        }

        const isNewAttempt =
          currentPayment.status === PAYMENT_STATUS.UNPAID ||
          currentPayment.status === PAYMENT_STATUS.FAILED ||
          expiredSessionDetected;

        if (expiredSessionDetected) {
          currentPayment.checkoutAttempt =
            (currentPayment.checkoutAttempt ?? 0) + 1;
        }

        if (isNewAttempt) {
          currentPayment.checkoutAttemptStartedAt = new Date();
          currentPayment.checkoutAmountInCents = amountInCents;

          checkoutIdempotencyKey =
            `ecocycle-checkout-${requestId}-${currentPayment.checkoutAttempt}-${amountInCents}`;

          currentPayment.checkoutIdempotencyKey = checkoutIdempotencyKey;
        } else if (currentPayment.status === PAYMENT_STATUS.PENDING) {
          const attemptStartedAt = currentPayment.checkoutAttemptStartedAt;
          const attemptAge = attemptStartedAt instanceof Date
            ? Date.now() - attemptStartedAt.getTime()
            : Number.POSITIVE_INFINITY;

          if (
            !currentPayment.checkoutIdempotencyKey ||
            !Number.isFinite(attemptAge) ||
            attemptAge >= 23 * 60 * 60 * 1000
          ) {
            throw new ApiError(
              409,
              "This payment attempt needs reconciliation before another checkout can be created."
            );
          }

          if (
            currentPayment.checkoutAmountInCents !== amountInCents ||
            Math.round(currentPayment.amount * 100) !== amountInCents
          ) {
            throw new ApiError(
              409,
              "The payment amount has changed. Please contact support."
            );
          }

          checkoutIdempotencyKey = currentPayment.checkoutIdempotencyKey;
        } else {
          throw new ApiError(409, "The payment state cannot start a checkout.");
        }

        currentPayment.amount = amountInCents / 100;
        currentPayment.currency = "USD";
        currentPayment.gateway = "Stripe";
        currentPayment.method = "CARD";
        currentPayment.status = PAYMENT_STATUS.PENDING;

        await currentPayment.save({ session: dbSession });

        currentRequest.paymentStatus = PAYMENT_STATUS.PENDING;
        await currentRequest.save({ session: dbSession });
      });
    } finally {
      await dbSession.endSession();
    }

    const frontendUrl = env.FRONTEND_URL.replace(/\/+$/, "");

    if (!checkoutIdempotencyKey) {
      throw new ApiError(500, "Checkout idempotency key was not initialized.");
    }

    const idempotencyKey = checkoutIdempotencyKey;

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: request.customerEmail,
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `EcoCycle Collection - ${request.requestNumber}`,
                description: "Final waste collection fee",
              },
              unit_amount: amountInCents,
            },
            quantity: 1,
          },
        ],
        metadata: {
          paymentId,
          requestId,
          customerId,
          requestNumber: request.requestNumber,
        },
        payment_intent_data: {
          metadata: {
            paymentId,
            requestId,
            customerId,
            requestNumber: request.requestNumber,
          },
        },
        success_url: `${frontendUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendUrl}/payment/cancelled?requestId=${request._id}`,
      },
      {
        idempotencyKey,
      }
    );

    if (!session.url) {
      throw new Error("Stripe did not return a Checkout URL.");
    }

    // Save the Session ID only if this process still owns the lock.
    const savedPayment = await Payment.findOneAndUpdate(
      {
        _id: paymentId,
        customerId,
        checkoutLockToken: lockToken,
        status: PAYMENT_STATUS.PENDING,
      },
      {
        $set: {
          stripeCheckoutSessionId: session.id,
        },
        $addToSet: {
          stripeCheckoutSessionHistory: session.id,
        },
      },
      { new: true }
    );

    if (!savedPayment) {
      throw new ApiError(
        409,
        "Checkout was created but its state changed. Please retry."
      );
    }

    await releaseCheckoutLock();

    return {
      checkoutUrl: session.url,
      sessionId: session.id,
      paymentId,
    };
  } catch (error) {
    // Do not mark the payment FAILED here.
    // Stripe may have created the Session even if the response was lost.
    // A retry must reuse the same attempt/idempotency key.
    await releaseCheckoutLock().catch((releaseError) => {
      console.error("Failed to release Checkout lock:", releaseError);
    });

    throw error;
  }
};
