import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { createOperator } from "./user.service.js";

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

