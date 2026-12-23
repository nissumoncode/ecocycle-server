import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import upload from "../../middlewares/upload.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  assignOperatorController,
  reassignOperatorController,
  rejectRequestController,
  getOperatorAssignmentsController,
  getOperatorAssignmentDetailsController,
  updateOperatorCollectionController,
} from "./collection.controller.js";
import {
  assignOperatorSchema,
  rejectRequestSchema,
  updateCollectionStatusSchema,
} from "./collection.validation.js";

const router = Router();

// Admin: approve & assign an operator to a collection request.
router.post(
  "/:id/assign",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(assignOperatorSchema),
  assignOperatorController
);

// Admin: reassign operator before collection starts.
router.patch(
  "/:id/reassign",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(assignOperatorSchema),
  reassignOperatorController
);

// Admin: reject request before collection starts.
router.patch(
  "/:id/reject",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  validate(rejectRequestSchema),
  rejectRequestController
);

// Operator: view only their own assigned requests.
router.get(
  "/my-assignments",
  authMiddleware,
  authorizeRoles(USER_ROLES.OPERATOR),
  getOperatorAssignmentsController
);

// Operator: view one of their assigned requests.
router.get(
  "/my-assignments/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.OPERATOR),
  getOperatorAssignmentDetailsController
);

// Operator: schedule a pickup or submit collection details and proof.
router.patch(
  "/my-assignments/:id/status",
  authMiddleware,
  authorizeRoles(USER_ROLES.OPERATOR),
  upload.single("collectionProof"),
  validate(updateCollectionStatusSchema),
  updateOperatorCollectionController
);

export default router;
