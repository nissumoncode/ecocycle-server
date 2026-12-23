import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  getActiveRecyclingCentersController,
  getAllRecyclingCentersController,
  createRecyclingCenterController,
  updateRecyclingCenterController,
  deleteRecyclingCenterController,
} from "./recycling-center.controller.js";
import {
  createRecyclingCenterSchema,
  updateRecyclingCenterSchema,
} from "./recycling-center.validation.js";

const router = Router();

router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAllRecyclingCentersController
);

router.post(
  "/",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(createRecyclingCenterSchema),
  createRecyclingCenterController
);

router.patch(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(updateRecyclingCenterSchema),
  updateRecyclingCenterController
);

router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  deleteRecyclingCenterController
);

router.get(
  "/",
  authMiddleware,
  authorizeRoles(USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  getActiveRecyclingCentersController
);

export default router;
