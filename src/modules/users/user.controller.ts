import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { getAdminUsers } from "./user.service.js";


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

