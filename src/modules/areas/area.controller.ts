import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getActiveAreas,
  getAllAreas,
  createArea,
  updateArea,
  deleteArea,
} from "./area.service.js";

export const getActiveAreasController = asyncHandler(
  async (req: Request, res: Response) => {
    const city =
      typeof req.query.city === "string" ? req.query.city : undefined;

    const areas = await getActiveAreas(city);

    res.status(200).json({
      success: true,
      message: "Active service areas retrieved successfully.",
      data: areas,
    });
  }
);

export const getAllAreasController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAllAreas(req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "All service areas retrieved successfully.",
      data: result.items,
      pagination: result.pagination,
    });
  }
);

export const createAreaController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Authentication required.");
    }

    const area = await createArea(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: "Service area created successfully.",
      data: area,
    });
  }
);

export const updateAreaController = asyncHandler(
  async (req: Request, res: Response) => {
    const areaId = req.params.id;

    if (typeof areaId !== "string") {
      throw new ApiError(400, "Invalid service area ID.");
    }

    const area = await updateArea(areaId, req.body);

    res.status(200).json({
      success: true,
      message: "Service area updated successfully.",
      data: area,
    });
  }
);

export const deleteAreaController = asyncHandler(
  async (req: Request, res: Response) => {
    const areaId = req.params.id;

    if (typeof areaId !== "string") {
      throw new ApiError(400, "Invalid service area ID.");
    }

    const result = await deleteArea(areaId);

    res.status(200).json({
      success: true,
      message: "Service area deleted successfully.",
      data: result,
    });
  }
);
