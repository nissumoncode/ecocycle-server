import { Types } from "mongoose";
import Notification, {
  type INotification,
} from "./notification.model.js";
import { ApiError } from "../../utils/ApiError.js";

interface CreateNotificationInput {
  recipientId: string;
  recipientRole: string;
  title: string;
  message: string;
  type?: string;
  link?: string;
  deduplicationKey?: string;
}

export const createNotification = async (
  input: CreateNotificationInput
): Promise<INotification> => {
  if (input.deduplicationKey) {
    const { deduplicationKey, ...notificationData } = input;

    const notification = await Notification.findOneAndUpdate(
      { deduplicationKey },
      {
        $setOnInsert: {
          ...notificationData,
          deduplicationKey,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );

    return notification;
  }

  return Notification.create(input);
};

export const getUserNotifications = async (
  recipientId: string,
  recipientRole: string,
  limit = 20,
  unreadOnly = false
) => {
  const safeLimit = Number.isFinite(limit)
    ? Math.min(Math.max(Math.floor(limit), 1), 50)
    : 20;

  const filter = {
    recipientId,
    recipientRole,
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean(),
    Notification.countDocuments({
      recipientId,
      recipientRole,
      isRead: false,
    }),
  ]);

  return { notifications, unreadCount };
};

export const markNotificationAsRead = async (
  recipientId: string,
  recipientRole: string,
  notificationId: string
) => {
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new ApiError(400, "Invalid notification ID.");
  }

  const notification = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      recipientId,
      recipientRole,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
    { new: true }
  );

  if (notification) return notification;

  const existing = await Notification.findOne({
    _id: notificationId,
    recipientId,
    recipientRole,
  });

  if (!existing) {
    throw new ApiError(404, "Notification not found.");
  }

  return existing;
};

export const markAllNotificationsAsRead = async (
  recipientId: string,
  recipientRole: string
) => {
  const result = await Notification.updateMany(
    {
      recipientId,
      recipientRole,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return { modifiedCount: result.modifiedCount };
};

export const notifySafe = async (
  input: CreateNotificationInput
): Promise<void> => {
  try {
    await createNotification(input);
  } catch (error) {
    console.error("Notification emit failed:", error);
  }
};

export const notifyAdmins = async (
  input: Omit<CreateNotificationInput, "recipientId" | "recipientRole">
): Promise<void> => {
  try {
    const admins = await Notification.db
      .collection("user")
      .find({ role: "admin" })
      .project({ _id: 1, id: 1 })
      .toArray();

    if (admins.length === 0) {
      console.warn("Admin notification skipped: no admin users found.");
      return;
    }

    const results = await Promise.allSettled(
      admins.map((admin) => {
        const recipientId =
          typeof admin.id === "string" && admin.id.trim()
            ? admin.id
            : String(admin._id);

        return createNotification({
          ...input,
          recipientId,
          recipientRole: "admin",
          ...(input.deduplicationKey
            ? { deduplicationKey: `${input.deduplicationKey}:${recipientId}` }
            : {}),
        });
      })
    );

    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error(
          `Admin notification failed for recipient ${index + 1}:`,
          result.reason
        );
      }
    });
  } catch (error) {
    console.error("Admin notification emit failed:", error);
  }
};