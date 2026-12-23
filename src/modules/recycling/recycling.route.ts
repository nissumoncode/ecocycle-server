import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import { createRecyclingSchema } from "./recycling.validation.js";
import {
  getOperatorRecyclingQueueController,
  getRecyclingByRequestController,
  saveRecyclingRecordsController,
  completeRecycledRequestController,
} from "./recycling.controller.js";

const router = Router();

router.use(authMiddleware);

router.get(
  "/operator/requests",
  authorizeRoles(USER_ROLES.OPERATOR),
  getOperatorRecyclingQueueController
);

router.get(
  "/request/:requestId",
  authorizeRoles(USER_ROLES.CUSTOMER, USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  getRecyclingByRequestController
);

router.put(
  "/request/:requestId",
  authorizeRoles(USER_ROLES.OPERATOR),
  validate(createRecyclingSchema),
  saveRecyclingRecordsController
);

router.patch(
  "/request/:requestId/complete",
  authorizeRoles(USER_ROLES.OPERATOR),
  completeRecycledRequestController
);

export default router;
