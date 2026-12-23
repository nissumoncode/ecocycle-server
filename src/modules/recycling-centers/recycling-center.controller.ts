import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getActiveRecyclingCenters,
  getAllRecyclingCenters,
  createRecyclingCenter,
  updateRecyclingCenter,
  deleteRecyclingCenter,
} from "./recycling-center.service.js";

export const getActiveRecyclingCentersController = asyncHandler(
  async (_req: Request, res: Response) => {
    const centers = await getActiveRecyclingCenters();

    res.status(200).json({
      success: true,
      message: "Active recycling centers retrieved successfully.",
      data: centers,
    });
  }
);

export const getAllRecyclingCentersController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAllRecyclingCenters(
      req.query as Record<string, unknown>
    );

    res.status(200).json({
      success: true,
      message: "All recycling centers retrieved successfully.",
      data: result.items,
      pagination: result.pagination,
    });
  }
);

export const createRecyclingCenterController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Authentication required.");
    }

    const center = await createRecyclingCenter(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: "Recycling center created successfully.",
      data: center,
    });
  }
);

export const updateRecyclingCenterController = asyncHandler(
  async (req: Request, res: Response) => {
    const centerId = req.params.id;
    if (typeof centerId !== "string") {
      throw new ApiError(400, "Invalid recycling center ID.");
    }

    const center = await updateRecyclingCenter(centerId, req.body);

    res.status(200).json({
      success: true,
      message: "Recycling center updated successfully.",
      data: center,
    });
  }
);

export const deleteRecyclingCenterController = asyncHandler(
  async (req: Request, res: Response) => {
    const centerId = req.params.id;
    if (typeof centerId !== "string") {
      throw new ApiError(400, "Invalid recycling center ID.");
    }

    const result = await deleteRecyclingCenter(centerId);

    res.status(200).json({
      success: true,
      message: "Recycling center deleted successfully.",
      data: result,
    });
  }
);
