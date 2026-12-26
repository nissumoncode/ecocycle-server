import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { createOperator, getAdminUsers } from "./user.service.js";

export const createOperatorController = asyncHandler(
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

export const getAdminUsersController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAdminUsers(req.query as Record<string, unknown>);

    res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: result,
    });
  }
);

