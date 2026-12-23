import { Router } from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import authorizeRoles from "../../middlewares/role.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import upload from "../../middlewares/upload.middleware.js";
import { USER_ROLES } from "../../constants/index.js";
import {
  getActiveCategoriesController,
  getCategoryByIdController,
  getAllCategoriesController,
  createCategoryController,
  updateCategoryController,
  deleteCategoryController,
} from "./category.controller.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "./category.validation.js";

const router = Router();

// Admin management routes
router.get(
  "/admin",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  getAllCategoriesController
);

router.post(
  "/",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  upload.single("image"),
  validate(createCategorySchema),
  createCategoryController
);

router.patch(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  upload.single("image"),
  validate(updateCategorySchema),
  updateCategoryController
);

router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles(USER_ROLES.ADMIN),
  deleteCategoryController
);

// Public active category routes
router.get("/", getActiveCategoriesController);
router.get("/:id", getCategoryByIdController);

export default router;
