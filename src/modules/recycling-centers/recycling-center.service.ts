import { Types } from "mongoose";
import RecyclingCenter from "./recycling-center.model.js";
import Recycling from "../recycling/recycling.model.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getActiveRecyclingCenters = async () => {
  return RecyclingCenter.find({ isActive: true })
    .select("name address city phone email notes isActive")
    .sort({ city: 1, name: 1 })
    .lean();
};

export const getAllRecyclingCenters = async (
  query: Record<string, unknown> = {}
) => {
  const filter: Record<string, unknown> = {};

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [{ name: regex }, { city: regex }, { address: regex }];
  }

  if (query.status === "active") filter.isActive = true;
  if (query.status === "inactive") filter.isActive = false;

  const { page, limit, skip } = parsePagination(query, 20, 100);

  const [centers, total, usageAgg] = await Promise.all([
    RecyclingCenter.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RecyclingCenter.countDocuments(filter),
    Recycling.aggregate<{ _id: string; count: number; totalRecycled: number }>([
      { $match: { recyclingCenterId: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$recyclingCenterId",
          count: { $sum: 1 },
          totalRecycled: { $sum: "$recyclableWeight" },
        },
      },
    ]),
  ]);

  const usageMap = new Map(usageAgg.map((entry) => [entry._id, entry]));

  return {
    items: centers.map((center) => {
      const usage = usageMap.get(String(center._id));
      return {
        ...center,
        usageCount: usage?.count ?? 0,
        totalRecycled: Number((usage?.totalRecycled ?? 0).toFixed(2)),
      };
    }),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const createRecyclingCenter = async (
  input: {
    name: string;
    address: string;
    city: string;
    phone?: string;
    email?: string;
    notes?: string;
    isActive?: boolean;
  },
  adminId: string
) => {
  const existing = await RecyclingCenter.findOne({
    name: { $regex: `^${escapeRegex(input.name)}$`, $options: "i" },
    city: { $regex: `^${escapeRegex(input.city)}$`, $options: "i" },
  });

  if (existing) {
    throw new ApiError(
      409,
      "A recycling center with this name already exists in this city."
    );
  }

  return RecyclingCenter.create({
    ...input,
    ...(input.email ? { email: input.email } : {}),
    createdBy: adminId,
  });
};

export const updateRecyclingCenter = async (
  centerId: string,
  input: {
    name?: string;
    address?: string;
    city?: string;
    phone?: string;
    email?: string;
    notes?: string;
    isActive?: boolean;
  }
) => {
  if (!Types.ObjectId.isValid(centerId)) {
    throw new ApiError(400, "Invalid recycling center ID.");
  }

  const center = await RecyclingCenter.findById(centerId);

  if (!center) {
    throw new ApiError(404, "Recycling center not found.");
  }

  const nextName = input.name ?? center.name;
  const nextCity = input.city ?? center.city;

  if (input.name || input.city) {
    const duplicate = await RecyclingCenter.findOne({
      _id: { $ne: centerId },
      name: { $regex: `^${escapeRegex(nextName)}$`, $options: "i" },
      city: { $regex: `^${escapeRegex(nextCity)}$`, $options: "i" },
    });

    if (duplicate) {
      throw new ApiError(
        409,
        "A recycling center with this name already exists in this city."
      );
    }
  }

  Object.assign(center, input);
  await center.save();

  return center;
};

export const deleteRecyclingCenter = async (centerId: string) => {
  if (!Types.ObjectId.isValid(centerId)) {
    throw new ApiError(400, "Invalid recycling center ID.");
  }

  const center = await RecyclingCenter.findById(centerId);

  if (!center) {
    throw new ApiError(404, "Recycling center not found.");
  }

  const usageCount = await Recycling.countDocuments({
    recyclingCenterId: centerId,
  });

  if (usageCount > 0) {
    throw new ApiError(
      409,
      "This recycling center is referenced by recycling records. Deactivate it instead of deleting."
    );
  }

  await center.deleteOne();
  return { deletedId: centerId };
};
