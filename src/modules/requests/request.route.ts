import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import { createRequestSchema } from "./request.validation.js";
import {
  createRequestController,
  getRequestsController,
  getRequestDetailsController,
  cancelRequestController,
} from "./request.controller.js";

const router = Router();

router.use(authMiddleware, authorizeRoles(USER_ROLES.CUSTOMER));

router.post("/", validate(createRequestSchema), createRequestController);
router.get("/", getRequestsController);
router.get("/:id", getRequestDetailsController);
router.patch("/:id/cancel", cancelRequestController);

export default router;
