import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  getActiveAreasController,
  getAllAreasController,
  createAreaController,
  updateAreaController,
  deleteAreaController,
} from "./area.controller.js";
import {
  createAreaSchema,
  updateAreaSchema,
} from "./area.validation.js";

const router = Router();

router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAllAreasController
);

router.post(
  "/",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(createAreaSchema),
  createAreaController
);

router.patch(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(updateAreaSchema),
  updateAreaController
);

router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  deleteAreaController
);

router.get("/", getActiveAreasController);

export default router;
