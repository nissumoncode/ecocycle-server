import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import { createOperatorSchema } from "../users/user.validation.js";
import { updateOperatorSchema } from "./operator.validation.js";
import {
  getOperatorsController,
  getOperatorByIdController,
  createOperatorAdminController,
  updateOperatorController,
  deleteOperatorController,
} from "./operator.controller.js";

const router = Router();

router.use(authMiddleware, authorizeRoles(USER_ROLES.ADMIN));

router.get("/", getOperatorsController);
router.post("/", validate(createOperatorSchema), createOperatorAdminController);
router.get("/:id", getOperatorByIdController);
router.patch("/:id", validate(updateOperatorSchema), updateOperatorController);
router.delete("/:id", deleteOperatorController);

export default router;
