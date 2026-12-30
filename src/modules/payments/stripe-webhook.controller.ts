import mongoose from "mongoose";
import type { Request, Response } from "express";
import type Stripe from "stripe";
import Payment from "./payment.model.js";
import CollectionRequest from "../requests/request.model.js";
import { PAYMENT_STATUS, REQUEST_STATUS } from "../../constants/index.js";
import { env } from "../../config/env.js";
import { stripe } from "../../config/stripe.js";
import {
  createNotification,
  notifyAdmins,
  notifySafe,
} from "../notifications/notification.service.js";
import { NOTIFICATION_TYPES } from "../notifications/notification.model.js";

export const stripeWebhookController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const signature = req.headers["stripe-signature"];

  if (!env.STRIPE_WEBHOOK_SECRET) {
    res.status(500).json({
      success: false,
      message: "Stripe webhook secret is not configured.",
    });
    return;
  }

  if (typeof signature !== "string" || !Buffer.isBuffer(req.body)) {
    res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook request.",
    });
    return;
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    res.status(400).json({
      success: false,
      message: "Invalid webhook signature.",
    });
    return;
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status !== "paid") {
        res.status(200).json({ received: true });
        return;
      }

      const paymentId = session.metadata?.paymentId;
      const requestId = session.metadata?.requestId;
      const customerId = session.metadata?.customerId;

      if (!paymentId || !requestId || !customerId) {
        console.error("Stripe session metadata is incomplete:", session.id);
        res.status(400).json({
          success: false,
          message: "Required payment metadata is missing.",
        });
        return;
      }

      const transactionId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id;

      let notificationRequestNumber = "";
      let notificationOperatorId = "";
      let notificationOperatorName = "";
      let staleSessionEvent = false;

      const dbSession = await mongoose.startSession();

      try {
        await dbSession.withTransaction(async () => {
          const payment = await Payment.findOne({
            _id: paymentId,
            requestId,
            customerId,
          }).session(dbSession);

          if (!payment) {
            throw new Error(
              `Payment record not found for Stripe session: ${session.id}`
            );
          }

          if (payment.stripeCheckoutSessionId !== session.id) {
            if (payment.stripeCheckoutSessionHistory?.includes(session.id)) {
              staleSessionEvent = true;
              return;
            }

            throw new Error(
              `Stripe session is not yet associated with payment: ${session.id}`
            );
          }

          const expectedAmount = Math.round(payment.amount * 100);

          if (
            session.currency?.toLowerCase() !== payment.currency.toLowerCase() ||
            session.amount_total !== expectedAmount
          ) {
            throw new Error(
              `Stripe payment amount/currency mismatch: ${session.id}`
            );
          }

          const collectionRequest = await CollectionRequest.findOne({
            _id: requestId,
            customerId,
          }).session(dbSession);

          if (!collectionRequest) {
            throw new Error(
              "Collection request not found for verified payment."
            );
          }

          if (
            collectionRequest.paymentStatus !== PAYMENT_STATUS.PAID &&
            collectionRequest.status !== REQUEST_STATUS.AWAITING_PAYMENT
          ) {
            throw new Error(
              "Collection request is not awaiting payment."
            );
          }

          if (
            collectionRequest.paymentStatus === PAYMENT_STATUS.PAID &&
            collectionRequest.status !== REQUEST_STATUS.PAID &&
            collectionRequest.status !== REQUEST_STATUS.COMPLETED
          ) {
            throw new Error(
              "Collection request has an inconsistent payment state."
            );
          }

          // Update the request only once, even if Stripe retries the event.
          if (collectionRequest.paymentStatus !== PAYMENT_STATUS.PAID) {
            collectionRequest.paymentStatus = PAYMENT_STATUS.PAID;
            collectionRequest.status = REQUEST_STATUS.PAID;
            collectionRequest.timeline.push({
              status: REQUEST_STATUS.PAID,
              note: `Payment successfully verified through Stripe. Transaction: ${transactionId ?? session.id}`,
              createdAt: new Date(),
            });

            await collectionRequest.save({ session: dbSession });
          }

          if (payment.status !== PAYMENT_STATUS.PAID) {
            payment.status = PAYMENT_STATUS.PAID;
            payment.paidAt = new Date();

            if (transactionId) {
              payment.transactionId = transactionId;
            }

            payment.gatewayReference = session.id;
            payment.set("checkoutLockToken", undefined);
            payment.set("checkoutLockExpiresAt", undefined);
            await payment.save({ session: dbSession });
          }

          notificationRequestNumber = collectionRequest.requestNumber;
          notificationOperatorId = collectionRequest.assignedOperatorId
            ? String(collectionRequest.assignedOperatorId)
            : "";
          notificationOperatorName =
            collectionRequest.assignedOperatorName ?? "Assigned operator";
        });
      } finally {
        await dbSession.endSession();
      }

      if (staleSessionEvent) {
        console.log("Ignored stale Stripe success event:", session.id);
        res.status(200).json({ received: true, ignored: "stale_session" });
        return;
      }

      if (notificationRequestNumber) {
        const paymentNotificationKey = `stripe:${session.id}:payment_success`;

        await createNotification({
          recipientId: customerId,
          recipientRole: "customer",
          title: "Payment successful",
          message: `Your payment for request ${notificationRequestNumber} has been verified successfully.`,
          type: NOTIFICATION_TYPES.PAYMENT_SUCCESS,
          link: `/dashboard/requests/${requestId}`,
          deduplicationKey: paymentNotificationKey,
        });

        await notifyAdmins({
          title: "Customer payment successful",
          message: `Payment for collection request ${notificationRequestNumber} has been verified successfully.`,
          type: NOTIFICATION_TYPES.PAYMENT_SUCCESS,
          link: `/admin/requests/${requestId}`,
          deduplicationKey: `${paymentNotificationKey}:admin`,
        });

        if (notificationOperatorId) {
          await notifySafe({
            recipientId: notificationOperatorId,
            recipientRole: "operator",
            title: "Payment received for assigned request",
            message: `Payment for request ${notificationRequestNumber} has been verified successfully. This request is assigned to ${notificationOperatorName}.`,
            type: NOTIFICATION_TYPES.PAYMENT_SUCCESS,
            link: `/operator/requests/${requestId}`,
            deduplicationKey: `${paymentNotificationKey}:operator`,
          });
        }
      }

      console.log("Stripe payment verified:", session.id);
    } else if (
      event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const paymentId = session.metadata?.paymentId;
      const requestId = session.metadata?.requestId;
      const customerId = session.metadata?.customerId;

      if (paymentId && requestId && customerId) {
        let notificationRequestNumber = "";
        let staleSessionEvent = false;

        const dbSession = await mongoose.startSession();

        try {
          await dbSession.withTransaction(async () => {
            const payment = await Payment.findOne({
              _id: paymentId,
              requestId,
              customerId,
            }).session(dbSession);

            if (!payment) {
              throw new Error(
                `Payment record not found for Stripe session: ${session.id}`
              );
            }

            if (payment.stripeCheckoutSessionId !== session.id) {
              if (payment.stripeCheckoutSessionHistory?.includes(session.id)) {
                staleSessionEvent = true;
                return;
              }

              throw new Error(
                `Stripe session is not yet associated with payment: ${session.id}`
              );
            }

            const collectionRequest = await CollectionRequest.findOne({
              _id: requestId,
              customerId,
            }).session(dbSession);

            if (!collectionRequest) {
              throw new Error(
                "Collection request not found for failed payment."
              );
            }

            // A failure event must never reverse a successful payment.
            if (
              payment.status === PAYMENT_STATUS.PAID ||
              collectionRequest.paymentStatus === PAYMENT_STATUS.PAID ||
              collectionRequest.status === REQUEST_STATUS.PAID ||
              collectionRequest.status === REQUEST_STATUS.COMPLETED
            ) {
              return;
            }

            // Both records must represent the same pending payment state.
            if (
              payment.status === PAYMENT_STATUS.PENDING &&
              collectionRequest.paymentStatus === PAYMENT_STATUS.PENDING &&
              collectionRequest.status === REQUEST_STATUS.AWAITING_PAYMENT
            ) {
              payment.status = PAYMENT_STATUS.FAILED;
              payment.set("checkoutLockToken", undefined);
              payment.set("checkoutLockExpiresAt", undefined);
              collectionRequest.paymentStatus = PAYMENT_STATUS.FAILED;

              collectionRequest.timeline.push({
                status: REQUEST_STATUS.AWAITING_PAYMENT,
                note: "Stripe Checkout session expired or payment failed. Customer can retry payment.",
                createdAt: new Date(),
              });

              // Both writes belong to the same MongoDB transaction.
              await payment.save({ session: dbSession });
              await collectionRequest.save({ session: dbSession });

              notificationRequestNumber = collectionRequest.requestNumber;
              return;
            }

            // A duplicate failure event is safe and may retry notification.
            if (
              payment.status === PAYMENT_STATUS.FAILED &&
              collectionRequest.paymentStatus === PAYMENT_STATUS.FAILED &&
              collectionRequest.status === REQUEST_STATUS.AWAITING_PAYMENT
            ) {
              notificationRequestNumber = collectionRequest.requestNumber;
              return;
            }

            // Unexpected state combinations must not partially update records.
            throw new Error(
              `Inconsistent payment/request state for Stripe session: ${session.id}`
            );
          });
        } finally {
          await dbSession.endSession();
        }

        if (staleSessionEvent) {
          console.log("Ignored stale Stripe failure event:", session.id);
          res.status(200).json({ received: true, ignored: "stale_session" });
          return;
        }

        if (notificationRequestNumber) {
          await createNotification({
            recipientId: customerId,
            recipientRole: "customer",
            title: "Payment unsuccessful",
            message: `Payment for request ${notificationRequestNumber} was unsuccessful or the Checkout session expired. You can retry your payment.`,
            type: NOTIFICATION_TYPES.PAYMENT_FAILED,
            link: `/dashboard/requests/${requestId}`,
            deduplicationKey: `stripe:${session.id}:payment_failed`,
          });
        }
      }

      console.log("Stripe Checkout session expired/failed:", session.id);
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
};