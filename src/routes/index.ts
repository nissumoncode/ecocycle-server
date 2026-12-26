﻿import { Router } from "express";
import aiRoutes from "../modules/ai/ai.route.js";
import contactRoutes from "../modules/contact/contact.route.js";
import userRoutes from "../modules/users/user.route.js";
import categoryRoutes from "../modules/categories/category.route.js";
import areaRoutes from "../modules/areas/area.route.js";
import requestRoutes from "../modules/requests/request.route.js";
import dashboardRoutes from "../modules/dashboard/dashboard.route.js";
import paymentRoutes from "../modules/payments/payment.route.js";
import collectionRoutes from "../modules/collections/collection.route.js";
import notificationRoutes from "../modules/notifications/notification.route.js";
import operatorRoutes from "../modules/operators/operator.route.js";
import recyclingCenterRoutes from "../modules/recycling-centers/recycling-center.route.js";
import recyclingRoutes from "../modules/recycling/recycling.route.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "EcoCycle API is running successfully",
  });
});

router.use("/contact", contactRoutes);
router.use("/ai", aiRoutes);
router.use("/users", userRoutes);
router.use("/operators", operatorRoutes);
router.use("/categories", categoryRoutes);
router.use("/areas", areaRoutes);
router.use("/recycling-centers", recyclingCenterRoutes);
router.use("/recycling", recyclingRoutes);
router.use("/requests", requestRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/payments", paymentRoutes);
router.use("/collections", collectionRoutes);
router.use("/notifications", notificationRoutes);

export default router;
