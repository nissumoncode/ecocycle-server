import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import {
  getNotificationsController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
} from "./notification.controller.js";

const router = Router();

router.use(authMiddleware);

router.get("/", getNotificationsController);
router.patch("/read-all", markAllNotificationsAsReadController);
router.patch("/:id/read", markNotificationAsReadController);

export default router;