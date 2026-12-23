import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  deleteCloudinaryImage,
  uploadImageBuffer,
} from "../../utils/cloudinaryUpload.js";
import {
  getActiveCategories,
  getCategoryById,
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "./category.service.js";

export const getActiveCategoriesController = asyncHandler(
  async (req: Request, res: Response) => {
    const search =
      typeof req.query.search === "string" ? req.query.search : undefined;
    const categories = await getActiveCategories(search);

    res.status(200).json({
      success: true,
      message: "Active waste categories retrieved successfully.",
      data: categories,
    });
  }
);

export const getCategoryByIdController = asyncHandler(
  async (req: Request, res: Response) => {
    const categoryId = req.params.id;
    if (typeof categoryId !== "string") {
      throw new ApiError(400, "Invalid category ID.");
    }

    const includeInactive = req.user?.role === "admin";
    const category = await getCategoryById(categoryId, includeInactive);

    res.status(200).json({
      success: true,
      message: "Waste category retrieved successfully.",
      data: category,
    });
  }
);

export const getAllCategoriesController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await getAllCategories(
      req.query as Record<string, unknown>
    );

    res.status(200).json({
      success: true,
      message: "All waste categories retrieved successfully.",
      data: result.items,
      pagination: result.pagination,
    });
  }
);

export const createCategoryController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Authentication required.");
    }

    const input = { ...(req.body ?? {}) } as {
      name: string;
      description?: string;
      unitPrice: number;
      imageUrl?: string;
      imagePublicId?: string;
      examples?: string[];
      isActive?: boolean;
    };

    if (!req.file && !input.imageUrl) {
      throw new ApiError(400, "A waste category image is required.");
    }

    let uploaded: { url: string; publicId: string } | undefined;

    if (req.file) {
      uploaded = await uploadImageBuffer(
        req.file,
        "ecocycle/categories",
        "Unable to upload category image. Please try again."
      );
      input.imageUrl = uploaded.url;
      input.imagePublicId = uploaded.publicId;
    }

    try {
      const category = await createCategory(input, req.user.id);

      res.status(201).json({
        success: true,
        message: "Waste category created successfully.",
        data: category,
      });
    } catch (error) {
      if (uploaded) {
        await deleteCloudinaryImage(uploaded.publicId);
      }
      throw error;
    }
  }
);

export const updateCategoryController = asyncHandler(
  async (req: Request, res: Response) => {
    const categoryId = req.params.id;

    if (typeof categoryId !== "string") {
      throw new ApiError(400, "Invalid category ID.");
    }

    const input = { ...(req.body ?? {}) } as {
      name?: string;
      description?: string;
      unitPrice?: number;
      imageUrl?: string;
      imagePublicId?: string;
      examples?: string[];
      isActive?: boolean;
    };

    if (!req.file && Object.keys(input).length === 0) {
      throw new ApiError(400, "At least one field or image is required.");
    }

    // Ensure category exists before uploading a replacement image.
    await getCategoryById(categoryId, true);

    let uploaded: { url: string; publicId: string } | undefined;

    if (req.file) {
      uploaded = await uploadImageBuffer(
        req.file,
        "ecocycle/categories",
        "Unable to upload category image. Please try again."
      );
      input.imageUrl = uploaded.url;
      input.imagePublicId = uploaded.publicId;
    }

    try {
      const category = await updateCategory(categoryId, input);

      res.status(200).json({
        success: true,
        message: "Waste category updated successfully.",
        data: category,
      });
    } catch (error) {
      if (uploaded) {
        await deleteCloudinaryImage(uploaded.publicId);
      }
      throw error;
    }
  }
);

export const deleteCategoryController = asyncHandler(
  async (req: Request, res: Response) => {
    const categoryId = req.params.id;

    if (typeof categoryId !== "string") {
      throw new ApiError(400, "Invalid category ID.");
    }

    const result = await deleteCategory(categoryId);

    res.status(200).json({
      success: true,
      message: "Waste category deleted successfully.",
      data: result,
    });
  }
);
