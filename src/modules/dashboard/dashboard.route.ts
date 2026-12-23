import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  getCustomerDashboardController,
  getOperatorDashboardController,
  getAdminDashboardController,
} from "./dashboard.controller.js";

const router = Router();

router.get(
  "/customer",
  authMiddleware,
  authorizeRoles(USER_ROLES.CUSTOMER),
  getCustomerDashboardController
);

router.get(
  "/operator",
  authMiddleware,
  authorizeRoles(USER_ROLES.OPERATOR),
  getOperatorDashboardController
);

router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminDashboardController
);

export default router;
