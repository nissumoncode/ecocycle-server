import { Types } from "mongoose";
import Area from "./area.model.js";
import CollectionRequest from "../requests/request.model.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getActiveAreas = async (city?: string) => {
  const filter: { isActive: boolean; city?: RegExp } = {
    isActive: true,
  };

  if (city?.trim()) {
    filter.city = new RegExp(`^${escapeRegex(city.trim())}$`, "i");
  }

  return Area.find(filter)
    .select("name city description isActive")
    .sort({ city: 1, name: 1 })
    .lean();
};

export const getAllAreas = async (query: Record<string, unknown> = {}) => {
  const filter: Record<string, unknown> = {};

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [{ name: regex }, { city: regex }, { description: regex }];
  }

  if (query.status === "active") filter.isActive = true;
  if (query.status === "inactive") filter.isActive = false;

  const { page, limit, skip } = parsePagination(query, 20, 100);

  const [areas, total, usageAgg] = await Promise.all([
    Area.find(filter)
      .sort({ city: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Area.countDocuments(filter),
    CollectionRequest.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$areaId", count: { $sum: 1 } } },
    ]),
  ]);

  const usageMap = new Map(usageAgg.map((entry) => [entry._id, entry.count]));

  return {
    items: areas.map((area) => ({
      ...area,
      usageCount: usageMap.get(String(area._id)) ?? 0,
    })),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const createArea = async (
  input: {
    name: string;
    city: string;
    description?: string;
    isActive?: boolean;
  },
  adminId: string
) => {
  const existing = await Area.findOne({
    name: { $regex: `^${escapeRegex(input.name)}$`, $options: "i" },
    city: { $regex: `^${escapeRegex(input.city)}$`, $options: "i" },
  });

  if (existing) {
    throw new ApiError(
      409,
      "This service area already exists in the selected city."
    );
  }

  return Area.create({
    ...input,
    createdBy: adminId,
  });
};

export const updateArea = async (
  areaId: string,
  input: {
    name?: string;
    city?: string;
    description?: string;
    isActive?: boolean;
  }
) => {
  if (!Types.ObjectId.isValid(areaId)) {
    throw new ApiError(400, "Invalid service area ID.");
  }

  const area = await Area.findById(areaId);

  if (!area) {
    throw new ApiError(404, "Service area not found.");
  }

  const nextName = input.name ?? area.name;
  const nextCity = input.city ?? area.city;

  if (input.name || input.city) {
    const duplicate = await Area.findOne({
      _id: { $ne: areaId },
      name: { $regex: `^${escapeRegex(nextName)}$`, $options: "i" },
      city: { $regex: `^${escapeRegex(nextCity)}$`, $options: "i" },
    });

    if (duplicate) {
      throw new ApiError(
        409,
        "This service area already exists in the selected city."
      );
    }
  }

  Object.assign(area, input);
  await area.save();

  return area;
};

export const deleteArea = async (areaId: string) => {
  if (!Types.ObjectId.isValid(areaId)) {
    throw new ApiError(400, "Invalid service area ID.");
  }

  const area = await Area.findById(areaId);

  if (!area) {
    throw new ApiError(404, "Service area not found.");
  }

  const usageCount = await CollectionRequest.countDocuments({ areaId });

  if (usageCount > 0) {
    throw new ApiError(
      409,
      "This area is referenced by existing collection requests. Deactivate it instead of deleting."
    );
  }

  await area.deleteOne();
  return { deletedId: areaId };
};
