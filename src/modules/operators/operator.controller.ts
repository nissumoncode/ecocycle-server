import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { createOperator } from "../users/user.service.js";
import {
  getOperators,
  getOperatorById,
  updateOperator,
  deleteOperator,
} from "./operator.service.js";

export const getOperatorsController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getOperators(req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "Operators retrieved successfully.",
      data: result.items,
      pagination: result.pagination,
    });
  }
);

export const getOperatorByIdController = asyncHandler(
  async (req: Request, res: Response) => {
    const operatorId = req.params.id;
    if (typeof operatorId !== "string") {
      throw new ApiError(400, "Invalid operator ID.");
    }

    const operator = await getOperatorById(operatorId);

    res.status(200).json({
      success: true,
      message: "Operator details retrieved successfully.",
      data: operator,
    });
  }
);

export const createOperatorAdminController = asyncHandler(
  async (req: Request, res: Response) => {
    const operator = await createOperator(req.body, req.headers);

    res.status(201).json({
      success: true,
      message: "Operator account created successfully.",
      data: {
        id: operator.id,
        name: operator.name,
        email: operator.email,
        role: operator.role,
      },
    });
  }
);

export const updateOperatorController = asyncHandler(
  async (req: Request, res: Response) => {
    const operatorId = req.params.id;
    if (typeof operatorId !== "string") {
      throw new ApiError(400, "Invalid operator ID.");
    }

    const operator = await updateOperator(operatorId, req.body);

    res.status(200).json({
      success: true,
      message: "Operator updated successfully.",
      data: operator,
    });
  }
);

export const deleteOperatorController = asyncHandler(
  async (req: Request, res: Response) => {
    const operatorId = req.params.id;
    if (typeof operatorId !== "string") {
      throw new ApiError(400, "Invalid operator ID.");
    }

    const result = await deleteOperator(operatorId);

    res.status(200).json({
      success: true,
      message: "Operator deleted successfully.",
      data: result,
    });
  }
);
