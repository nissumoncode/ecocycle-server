import { Types } from "mongoose";
import Category from "./category.model.js";
import CollectionRequest from "../requests/request.model.js";
import { ApiError } from "../../utils/ApiError.js";
import { deleteCloudinaryImage } from "../../utils/cloudinaryUpload.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getActiveCategories = async (search?: string) => {
  const filter: Record<string, unknown> = { isActive: true };

  if (search?.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: regex }, { description: regex }, { examples: regex }];
  }

  return Category.find(filter)
    .select("name description unitPrice imageUrl examples isActive")
    .sort({ name: 1 })
    .lean();
};

export const getCategoryById = async (
  categoryId: string,
  includeInactive = false
) => {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new ApiError(400, "Invalid category ID.");
  }

  const filter = includeInactive
    ? { _id: categoryId }
    : { _id: categoryId, isActive: true };

  const category = await Category.findOne(filter)
    .select("_id name description unitPrice imageUrl examples isActive")
    .lean();

  if (!category) {
    throw new ApiError(404, "Waste category not found.");
  }

  return category;
};

export const getAllCategories = async (query: Record<string, unknown> = {}) => {
  const filter: Record<string, unknown> = {};

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [{ name: regex }, { description: regex }];
  }

  if (query.status === "active") filter.isActive = true;
  if (query.status === "inactive") filter.isActive = false;

  const { page, limit, skip } = parsePagination(query, 20, 100);

  const sortOrder =
    query.sort === "oldest"
      ? { createdAt: 1 as const, _id: 1 as const }
      : query.sort === "name-asc"
        ? { name: 1 as const, _id: 1 as const }
        : query.sort === "name-desc"
          ? { name: -1 as const, _id: 1 as const }
          : { createdAt: -1 as const, _id: -1 as const };

  const [categories, total, usageAgg] = await Promise.all([
    Category.find(filter)
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
    Category.countDocuments(filter),
    CollectionRequest.aggregate<{ _id: string; count: number }>([
      { $unwind: "$categories" },
      { $group: { _id: "$categories.categoryId", count: { $sum: 1 } } },
    ]),
  ]);

  const usageMap = new Map(usageAgg.map((entry) => [entry._id, entry.count]));

  return {
    items: categories.map((category) => ({
      ...category,
      usageCount: usageMap.get(String(category._id)) ?? 0,
    })),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const createCategory = async (
  input: {
    name: string;
    description?: string;
    unitPrice: number;
    imageUrl?: string;
    imagePublicId?: string;
    examples?: string[];
    isActive?: boolean;
  },
  adminId: string
) => {
  const existing = await Category.findOne({
    name: { $regex: `^${escapeRegex(input.name)}$`, $options: "i" },
  });

  if (existing) {
    throw new ApiError(409, "A category with this name already exists.");
  }

  if (!input.imageUrl) {
    throw new ApiError(400, "A waste category image is required.");
  }

  return Category.create({
    ...input,
    examples: input.examples ?? [],
    createdBy: adminId,
  });
};

export const updateCategory = async (
  categoryId: string,
  input: {
    name?: string;
    description?: string;
    unitPrice?: number;
    imageUrl?: string;
    imagePublicId?: string;
    examples?: string[];
    isActive?: boolean;
  }
) => {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new ApiError(400, "Invalid category ID.");
  }

  const category = await Category.findById(categoryId);

  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  if (input.name) {
    const duplicate = await Category.findOne({
      _id: { $ne: categoryId },
      name: {
        $regex: `^${escapeRegex(input.name)}$`,
        $options: "i",
      },
    });

    if (duplicate) {
      throw new ApiError(409, "A category with this name already exists.");
    }
  }

  const previousPublicId = category.imagePublicId;

  Object.assign(category, input);
  await category.save();

  if (
    input.imagePublicId &&
    previousPublicId &&
    previousPublicId !== input.imagePublicId
  ) {
    await deleteCloudinaryImage(previousPublicId);
  }

  return category;
};

export const deleteCategory = async (categoryId: string) => {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new ApiError(400, "Invalid category ID.");
  }

  const category = await Category.findById(categoryId);

  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  const usageCount = await CollectionRequest.countDocuments({
    "categories.categoryId": categoryId,
  });

  if (usageCount > 0) {
    throw new ApiError(
      409,
      "This category is referenced by existing collection requests. Deactivate it instead of deleting."
    );
  }

  await category.deleteOne();
  await deleteCloudinaryImage(category.imagePublicId);

  return { deletedId: categoryId };
};
