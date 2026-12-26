import type { Document, Filter } from "mongodb";
import { ApiError } from "../../utils/ApiError.js";
import { db } from "../../lib/auth.js";
import { REQUEST_STATUS, USER_ROLES } from "../../constants/index.js";
import {
  buildUserIdFilter,
  getUserCollection,
  normalizeUserDoc,
  updateUserById,
} from "../../utils/userLookup.js";
import CollectionRequest from "../requests/request.model.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getOperators = async (query: Record<string, unknown> = {}) => {
  const conditions: Filter<Document>[] = [{ role: USER_ROLES.OPERATOR }];

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    conditions.push({
      $or: [{ name: regex }, { email: regex }, { phoneNumber: regex }],
    });
  }

  if (query.status === "active") {
    conditions.push({ banned: { $ne: true } });
  } else if (query.status === "inactive") {
    conditions.push({ banned: true });
  }

  const filter: Filter<Document> =
    conditions.length === 1 ? conditions[0]! : { $and: conditions };

  const { page, limit, skip } = parsePagination(query, 20, 100);
  const collection = getUserCollection();

  const [rawOperators, total, statsAgg] = await Promise.all([
    collection
      .find(filter)
      .sort(query.sort === "oldest" ? { createdAt: 1 } : query.sort === "name-asc" ? { name: 1, _id: 1 } : query.sort === "name-desc" ? { name: -1, _id: 1 } : { createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
    CollectionRequest.aggregate<{
      _id: string;
      totalAssigned: number;
      scheduledCount: number;
      completedCount: number;
      totalWasteCollected: number;
    }>([
      { $match: { assignedOperatorId: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$assignedOperatorId",
          totalAssigned: { $sum: 1 },
          scheduledCount: {
            $sum: {
              $cond: [{ $eq: ["$status", REQUEST_STATUS.SCHEDULED] }, 1, 0],
            },
          },
          completedCount: {
            $sum: {
              $cond: [{ $eq: ["$status", REQUEST_STATUS.COMPLETED] }, 1, 0],
            },
          },
          totalWasteCollected: {
            $sum: { $ifNull: ["$actualWeight", 0] },
          },
        },
      },
    ]),
  ]);

  const statsMap = new Map(statsAgg.map((entry) => [entry._id, entry]));

  const items = rawOperators.map((doc) => {
    const normalized = normalizeUserDoc(doc);
    const stats = statsMap.get(normalized.id);
    return {
      ...normalized,
      isActive: !normalized.banned,
      stats: {
        totalAssigned: stats?.totalAssigned ?? 0,
        scheduledCount: stats?.scheduledCount ?? 0,
        completedCount: stats?.completedCount ?? 0,
        totalWasteCollected: Number(
          (stats?.totalWasteCollected ?? 0).toFixed(2)
        ),
      },
    };
  });

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const getOperatorById = async (operatorId: string) => {
  const collection = getUserCollection();
  const doc = await collection.findOne({
    $and: [buildUserIdFilter(operatorId), { role: USER_ROLES.OPERATOR }],
  });

  if (!doc) {
    throw new ApiError(404, "Operator not found.");
  }

  const normalized = normalizeUserDoc(doc);

  const assignedRequests = await CollectionRequest.find({
    assignedOperatorId: normalized.id,
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const stats = {
    totalAssigned: assignedRequests.length,
    scheduledCount: assignedRequests.filter(
      (req) => req.status === REQUEST_STATUS.SCHEDULED
    ).length,
    completedCount: assignedRequests.filter(
      (req) => req.status === REQUEST_STATUS.COMPLETED
    ).length,
    totalWasteCollected: Number(
      assignedRequests
        .reduce((sum, req) => sum + (req.actualWeight ?? 0), 0)
        .toFixed(2)
    ),
  };

  return {
    ...normalized,
    isActive: !normalized.banned,
    stats,
    assignedRequests,
  };
};

export const updateOperator = async (
  operatorId: string,
  input: {
    name?: string;
    phoneNumber?: string;
    banned?: boolean;
    banReason?: string;
  }
) => {
  const collection = getUserCollection();
  const existing = await collection.findOne({
    $and: [buildUserIdFilter(operatorId), { role: USER_ROLES.OPERATOR }],
  });

  if (!existing) {
    throw new ApiError(404, "Operator not found.");
  }

  const update: Record<string, unknown> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.phoneNumber !== undefined) update.phoneNumber = input.phoneNumber;
  if (input.banned !== undefined) {
    update.banned = input.banned;
    update.banReason = input.banned ? (input.banReason ?? "Deactivated by Admin.") : null;
  }

  const updated = await updateUserById(operatorId, update);

  if (!updated) {
    throw new ApiError(404, "Operator not found.");
  }

  return {
    ...updated,
    isActive: !updated.banned,
  };
};

export const deleteOperator = async (operatorId: string) => {
  const collection = getUserCollection();
  const existing = await collection.findOne({
    $and: [buildUserIdFilter(operatorId), { role: USER_ROLES.OPERATOR }],
  });

  if (!existing) {
    throw new ApiError(404, "Operator not found.");
  }

  const normalized = normalizeUserDoc(existing);

  const usageCount = await CollectionRequest.countDocuments({
    assignedOperatorId: normalized.id,
  });

  if (usageCount > 0) {
    throw new ApiError(
      409,
      "This operator is referenced by existing collection requests. Deactivate the account instead of deleting."
    );
  }

  await db.collection("account").deleteMany({ userId: normalized.id });
  await db.collection("session").deleteMany({ userId: normalized.id });
  await collection.deleteOne({ _id: existing._id });

  return { deletedId: normalized.id };
};
