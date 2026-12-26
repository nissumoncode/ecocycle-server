import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  getPaymentsController,
  getPaymentDetailsController,
  createCheckoutController,
  getPaymentBySessionController,
  getAdminPaymentsController,
  getAdminPaymentDetailsController,
} from "./payment.controller.js";
import { checkoutSchema } from "./payment.validation.js";

const router = Router();

// Admin payment records (must be registered before /:id)
router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminPaymentsController
);
router.get(
  "/admin/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminPaymentDetailsController
);

router.use(authMiddleware, authorizeRoles(USER_ROLES.CUSTOMER));

router.post("/checkout", validate(checkoutSchema), createCheckoutController);
router.get("/session/:sessionId", getPaymentBySessionController);
router.get("/", getPaymentsController);
router.get("/:id", getPaymentDetailsController);

export default router;
