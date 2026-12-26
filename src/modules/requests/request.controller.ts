import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { uploadImageBuffer } from "../../utils/cloudinaryUpload.js";
import {
  createCollectionRequest,
  getCustomerRequests,
  getCustomerRequestById,
  cancelCustomerRequest,
  getAdminRequests,
  getAdminRequestById,
} from "./request.service.js";

const getCustomer = (req: Request) => {
  if (!req.user || req.user.role !== "customer") {
    throw new ApiError(401, "Customer authentication required.");
  }

  return {
    id: req.user.id,
    email: req.user.email,
  };
};

export const createRequestController = asyncHandler(
  async (req: Request, res: Response) => {
    const request = await createCollectionRequest(req.body, getCustomer(req));

    res.status(201).json({
      success: true,
      message: "Collection request submitted successfully.",
      data: request,
    });
  }
);

export const getRequestsController = asyncHandler(
  async (req: Request, res: Response) => {
    const customer = getCustomer(req);

    const requests = await getCustomerRequests(customer.id, {
      ...(typeof req.query.status === "string"
        ? { status: req.query.status }
        : {}),
      ...(typeof req.query.search === "string"
        ? { search: req.query.search }
        : {}),
      ...(typeof req.query.sort === "string"
        ? { sort: req.query.sort }
        : {}),
    });

    res.status(200).json({
      success: true,
      message: "Collection requests retrieved successfully.",
      data: requests,
    });
  }
);

export const getRequestDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await getCustomerRequestById(
      getCustomer(req).id,
      requestId
    );

    res.status(200).json({
      success: true,
      message: "Collection request details retrieved successfully.",
      data: request,
    });
  }
);

export const cancelRequestController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await cancelCustomerRequest(
      getCustomer(req).id,
      requestId
    );

    res.status(200).json({
      success: true,
      message: "Collection request cancelled successfully.",
      data: request,
    });
  }
);

export const uploadWasteImageController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw new ApiError(400, "Waste image file is required.");
    }

    const uploaded = await uploadImageBuffer(
      req.file,
      "ecocycle/waste-images",
      "Unable to upload waste image. Please try again."
    );

    res.status(200).json({
      success: true,
      message: "Waste image uploaded successfully.",
      data: uploaded,
    });
  }
);

export const getAdminRequestsController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAdminRequests(req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "Collection requests retrieved successfully.",
      data: result,
    });
  }
);

export const getAdminRequestDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await getAdminRequestById(requestId);

    res.status(200).json({
      success: true,
      message: "Collection request details retrieved successfully.",
      data: request,
    });
  }
);
