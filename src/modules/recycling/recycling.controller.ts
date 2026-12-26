import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getOperatorRecyclingQueue,
  getRecyclingByRequestId,
  saveRecyclingRecords,
  completeRecycledRequest,
} from "./recycling.service.js";

export const getOperatorRecyclingQueueController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) throw new ApiError(401, "Authentication required.");

    const data = await getOperatorRecyclingQueue(req.user.id, req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "Operator recycling queue retrieved successfully.",
      data,
    });
  }
);

export const getRecyclingByRequestController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const requestId = req.params.requestId;
    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const data = await getRecyclingByRequestId(requestId, req.user);

    res.status(200).json({
      success: true,
      message: "Recycling details retrieved successfully.",
      data,
    });
  }
);

export const saveRecyclingRecordsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) throw new ApiError(401, "Authentication required.");

    const requestId = req.params.requestId;
    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const records = await saveRecyclingRecords(
      req.user.id,
      requestId,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Recycling records saved successfully.",
      data: records,
    });
  }
);

export const completeRecycledRequestController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) throw new ApiError(401, "Authentication required.");

    const requestId = req.params.requestId;
    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await completeRecycledRequest(req.user.id, requestId);

    res.status(200).json({
      success: true,
      message: "Collection request marked as completed.",
      data: request,
    });
  }
);
