import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notification.service.js";

const getCurrentUser = (req: Request) => {
  if (!req.user) {
    throw new ApiError(401, "Authentication required.");
  }

  return {
    id: req.user.id,
    role: req.user.role,
  };
};

export const getNotificationsController = asyncHandler(
  async (req: Request, res: Response) => {
    const user = getCurrentUser(req);

    const limit =
      typeof req.query.limit === "string"
        ? Number(req.query.limit)
        : 20;

    const unreadOnly = req.query.unreadOnly === "true";

    const { notifications, unreadCount } = await getUserNotifications(
      user.id,
      user.role,
      limit,
      unreadOnly
    );

    res.status(200).json({
      success: true,
      message: "Notifications retrieved successfully.",
      data: {
        notifications,
        unreadCount,
      },
    });
  }
);

export const markNotificationAsReadController = asyncHandler(
  async (req: Request, res: Response) => {
    const user = getCurrentUser(req);
    const notificationId = req.params.id;

    if (typeof notificationId !== "string") {
      throw new ApiError(400, "Invalid notification ID.");
    }

    const notification = await markNotificationAsRead(
      user.id,
      user.role,
      notificationId
    );

    res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      data: notification,
    });
  }
);

export const markAllNotificationsAsReadController = asyncHandler(
  async (req: Request, res: Response) => {
    const user = getCurrentUser(req);

    const result = await markAllNotificationsAsRead(
      user.id,
      user.role
    );

    res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      data: result,
    });
  }
);