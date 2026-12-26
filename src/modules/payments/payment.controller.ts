import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getCustomerPayments,
  getCustomerPaymentById,
  createCustomerCheckoutSession,
  getCustomerPaymentBySessionId,
  getAdminPayments,
  getAdminPaymentById,
} from "./payment.service.js";

export const getPaymentsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const payments = await getCustomerPayments(
      req.user.id,
      typeof req.query.search === "string" ? req.query.search : undefined
    );

    res.status(200).json({
      success: true,
      message: "Payment history retrieved successfully.",
      data: payments,
    });
  }
);

export const getPaymentDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const paymentId = req.params.id;

    if (typeof paymentId !== "string") {
      throw new ApiError(400, "Invalid payment ID.");
    }

    const payment = await getCustomerPaymentById(
      req.user.id,
      paymentId
    );

    res.status(200).json({
      success: true,
      message: "Payment details retrieved successfully.",
      data: payment,
    });
  }
);

export const getPaymentBySessionController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const sessionId = req.params.sessionId;

    if (typeof sessionId !== "string" || !sessionId.trim()) {
      throw new ApiError(400, "Invalid Stripe session ID.");
    }

    const payment = await getCustomerPaymentBySessionId(
      req.user.id,
      sessionId
    );

    res.status(200).json({
      success: true,
      message: "Payment status retrieved successfully.",
      data: payment,
    });
  }
);

export const createCheckoutController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const { requestId } = req.body ?? {};

    if (typeof requestId !== "string" || !requestId.trim()) {
      throw new ApiError(400, "Collection request ID is required.");
    }

    const checkout = await createCustomerCheckoutSession(
      req.user.id,
      requestId.trim()
    );

    res.status(200).json({
      success: true,
      message: "Stripe Checkout Session created successfully.",
      data: checkout,
    });
  }
);

export const getAdminPaymentsController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAdminPayments(req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "Payment records retrieved successfully.",
      data: result,
    });
  }
);

export const getAdminPaymentDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    const paymentId = req.params.id;

    if (typeof paymentId !== "string") {
      throw new ApiError(400, "Invalid payment ID.");
    }

    const payment = await getAdminPaymentById(paymentId);

    res.status(200).json({
      success: true,
      message: "Payment details retrieved successfully.",
      data: payment,
    });
  }
);
