import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import upload from "../../middlewares/upload.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import { createRequestSchema } from "./request.validation.js";
import {
  createRequestController,
  getRequestsController,
  getRequestDetailsController,
  cancelRequestController,
  uploadWasteImageController,
  getAdminRequestsController,
  getAdminRequestDetailsController,
} from "./request.controller.js";

const router = Router();

// Admin management routes (must be registered before /:id)
router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminRequestsController
);
router.get(
  "/admin/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminRequestDetailsController
);

// Customer routes
router.post(
  "/upload-image",
  authMiddleware,
  authorizeRoles(USER_ROLES.CUSTOMER),
  upload.single("image"),
  uploadWasteImageController
);

router.use(authMiddleware, authorizeRoles(USER_ROLES.CUSTOMER));

router.post("/", validate(createRequestSchema), createRequestController);
router.get("/", getRequestsController);
router.get("/:id", getRequestDetailsController);
router.patch("/:id/cancel", cancelRequestController);

export default router;
