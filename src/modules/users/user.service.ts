import type { Document, Filter } from "mongodb";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { auth } from "../../lib/auth.js";
import { USER_ROLES } from "../../constants/index.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  getUserCollection,
  normalizeUserDoc,
} from "../../utils/userLookup.js";
import CollectionRequest from "../requests/request.model.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";
import type { CreateOperatorInput } from "./user.validation.js";

export const createOperator = async (
  input: CreateOperatorInput,
  requestHeaders: IncomingHttpHeaders,
) => {
  const email = input.email.trim().toLowerCase();
  const existing = await getUserCollection().findOne({ email });

  if (existing) {
    throw new ApiError(409, "An account with this email already exists.");
  }

  // The route is already protected by JWT authentication and the Admin role guard.
  // Use Better Auth's session-based Admin API only when a cookie is available.
  if (requestHeaders.cookie) {
    const result = await auth.api.createUser({
      body: {
        name: input.name,
        email,
        password: input.password,
        role: USER_ROLES.OPERATOR,
        data: {
          phoneNumber: input.phoneNumber,
        },
      },
      headers: fromNodeHeaders(requestHeaders),
    });

    return result.user;
  }

  // JWT-verified Admin request without a Better Auth session cookie.
  const ctx = await auth.$context;
  const hashedPassword = await ctx.password.hash(input.password);

  const createdUser = await ctx.internalAdapter.createUser(
    {
      name: input.name,
      email,
      emailVerified: true,
      role: USER_ROLES.OPERATOR,
      phoneNumber: input.phoneNumber,
    },
    { method: "admin" },
  );

  if (!createdUser) {
    throw new ApiError(500, "Failed to create operator account.");
  }

  await ctx.internalAdapter.createAccount({
    accountId: createdUser.id,
    providerId: "credential",
    userId: createdUser.id,
    password: hashedPassword,
  });

  return createdUser;
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAdminUsers = async (query: Record<string, unknown> = {}) => {
  const conditions: Filter<Document>[] = [];

  if (
    typeof query.role === "string" &&
    Object.values(USER_ROLES).includes(
      query.role as (typeof USER_ROLES)[keyof typeof USER_ROLES]
    )
  ) {
    conditions.push({ role: query.role });
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    conditions.push({
      $or: [{ name: regex }, { email: regex }, { phoneNumber: regex }],
    });
  }

  const filter: Filter<Document> =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]!
        : { $and: conditions };

  const { page, limit, skip } = parsePagination(query, 20, 100);
  const collection = getUserCollection();

  const [rawUsers, total, requestCounts] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
    CollectionRequest.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$customerId", count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(requestCounts.map((item) => [item._id, item.count]));

  return {
    items: rawUsers.map((doc) => {
      const normalized = normalizeUserDoc(doc);
      return {
        ...normalized,
        isActive: !normalized.banned,
        requestCount: countMap.get(normalized.id) ?? 0,
      };
    }),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

