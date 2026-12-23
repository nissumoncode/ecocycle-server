import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getCustomerDashboard,
  getOperatorDashboard,
  getAdminDashboard,
} from "./dashboard.service.js";

export const getCustomerDashboardController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const dashboard = await getCustomerDashboard(req.user.id);

    res.status(200).json({
      success: true,
      message: "Customer dashboard retrieved successfully.",
      data: dashboard,
    });
  }
);

export const getOperatorDashboardController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const dashboard = await getOperatorDashboard(req.user.id);

    res.status(200).json({
      success: true,
      message: "Operator dashboard retrieved successfully.",
      data: dashboard,
    });
  }
);

export const getAdminDashboardController = asyncHandler(
  async (_req: Request, res: Response) => {
    const dashboard = await getAdminDashboard();

    res.status(200).json({
      success: true,
      message: "Admin dashboard retrieved successfully.",
      data: dashboard,
    });
  }
);
