import { Router } from "express";
import validate from "../../middlewares/validate.middleware.js";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import upload from "../../middlewares/upload.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  createOperatorController,
  getAdminUsersController,
} from "./user.controller.js";
import { createOperatorSchema } from "./user.validation.js";
import { updateProfileSchema } from "./profile.validation.js";
import {
  getProfileController,
  updateProfileController,
} from "./profile.controller.js";

const router = Router();

router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminUsersController
);

router.get(
  "/me",
  authMiddleware,
  authorizeRoles(USER_ROLES.CUSTOMER, USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  getProfileController
);

router.patch(
  "/me",
  authMiddleware,
  authorizeRoles(USER_ROLES.CUSTOMER, USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  upload.single("image"),
  validate(updateProfileSchema),
  updateProfileController
);

router.post(
  "/operators",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(createOperatorSchema),
  createOperatorController
);

export default router;
