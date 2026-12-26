import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import {
  REQUEST_STATUS,
  PAYMENT_STATUS,
  USER_ROLES,
} from "../../constants/index.js";
import Category from "../categories/category.model.js";
import Area from "../areas/area.model.js";
import Payment from "../payments/payment.model.js";
import Recycling from "../recycling/recycling.model.js";
import CollectionRequest from "./request.model.js";
import { findUserById } from "../../utils/userLookup.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";
import { notifyAdmins, notifySafe } from "../notifications/notification.service.js";
import { NOTIFICATION_TYPES } from "../notifications/notification.model.js";
import type { CreateRequestInput } from "./request.validation.js";

interface CustomerIdentity {
  id: string;
  email: string;
}

export const createCollectionRequest = async (
  input: CreateRequestInput,
  customer: CustomerIdentity
) => {
  const user = await findUserById(customer.id);

  const customerName =
    user?.name && user.name.trim() ? user.name.trim() : "Customer";

  const customerPhone =
    user?.phoneNumber && user.phoneNumber.trim()
      ? user.phoneNumber.trim()
      : undefined;

  const uniqueCategoryIds = [
    ...new Set(input.categories.map((item) => item.categoryId)),
  ];

  if (uniqueCategoryIds.length !== input.categories.length) {
    throw new ApiError(400, "Duplicate waste categories are not allowed.");
  }

  const validObjectIds = uniqueCategoryIds.every((id) =>
    Types.ObjectId.isValid(id)
  );

  if (!validObjectIds) {
    throw new ApiError(400, "One or more category IDs are invalid.");
  }

  const categories = await Category.find({
    _id: { $in: uniqueCategoryIds },
    isActive: true,
  }).lean();

  if (categories.length !== uniqueCategoryIds.length) {
    throw new ApiError(
      400,
      "One or more selected waste categories are unavailable."
    );
  }

  if (!Types.ObjectId.isValid(input.areaId)) {
    throw new ApiError(400, "Invalid service area.");
  }

  const area = await Area.findOne({
    _id: input.areaId,
    isActive: true,
  }).lean();

  if (!area) {
    throw new ApiError(400, "The selected service area is not active.");
  }

  if (area.city.toLowerCase() !== input.city.trim().toLowerCase()) {
    throw new ApiError(
      400,
      "The selected service area does not belong to this city."
    );
  }

  const preferredDate = new Date(input.preferredDate);

  if (Number.isNaN(preferredDate.getTime())) {
    throw new ApiError(400, "Invalid preferred pickup date.");
  }

  const today = new Date();
  const preferredDay = Date.UTC(
    preferredDate.getUTCFullYear(),
    preferredDate.getUTCMonth(),
    preferredDate.getUTCDate()
  );
  const todayDay = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate()
  );

  if (preferredDay < todayDay) {
    throw new ApiError(400, "Preferred pickup date cannot be in the past.");
  }

  const selectedCategories = input.categories.map((item) => {
    const category = categories.find(
      (entry) => entry._id.toString() === item.categoryId
    );

    if (!category) {
      throw new ApiError(400, "Selected category could not be found.");
    }

    const estimatedFee = Number(
      (item.estimatedWeight * category.unitPrice).toFixed(2)
    );

    return {
      categoryId: category._id.toString(),
      categoryName: category.name,
      estimatedWeight: item.estimatedWeight,
      ...(item.description !== undefined
        ? { description: item.description }
        : {}),
      ...(item.imageUrl
        ? { imageUrl: item.imageUrl }
        : {}),
      unitPrice: category.unitPrice,
      estimatedFee,
    };
  });

  const estimatedTotalFee = Number(
    selectedCategories
      .reduce((total, item) => total + item.estimatedFee, 0)
      .toFixed(2)
  );

  const request = await CollectionRequest.create({
    requestNumber: `ECO-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`,
    customerId: customer.id,
    customerName,
    customerEmail: customer.email,
    ...(customerPhone ? { customerPhone } : {}),
    categories: selectedCategories,
    pickupAddress: input.pickupAddress,
    city: area.city,
    areaId: area._id.toString(),
    areaName: area.name,
    preferredDate,
    timeSlot: input.timeSlot,
    ...(input.instructions !== undefined
      ? { instructions: input.instructions }
      : {}),
    status: REQUEST_STATUS.REQUESTED,
    paymentStatus: PAYMENT_STATUS.UNPAID,
    estimatedTotalFee,
    actualWeight: null,
    finalFee: null,
    timeline: [
      {
        status: REQUEST_STATUS.REQUESTED,
        note: "Collection request submitted by customer.",
        createdAt: new Date(),
      },
    ],
  });

  await notifyAdmins({
    title: "New collection request",
    message: `${customerName} submitted request ${request.requestNumber} (${area.name}, ${area.city}).`,
    type: NOTIFICATION_TYPES.REQUEST_UPDATE,
    link: `/admin/requests/${String(request._id)}`,
    deduplicationKey: `req:${String(request._id)}:created:admin`,
  });

  return request;
};

export const getCustomerRequests = async (
  customerId: string,
  filters: { status?: string; search?: string; sort?: string }
) => {
  const query: Record<string, unknown> = { customerId };

  if (filters.status) {
    if (!Object.values(REQUEST_STATUS).includes(
      filters.status as (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS]
    )) {
      throw new ApiError(400, "Invalid request status filter.");
    }

    query.status = filters.status;
  }

  if (filters.search?.trim()) {
    query.requestNumber = {
      $regex: filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  }

  const sortOrder = filters.sort === "oldest" ? 1 : -1;

  return CollectionRequest.find(query)
    .sort({ createdAt: sortOrder })
    .lean();
};

export const getCustomerRequestById = async (
  customerId: string,
  requestId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    customerId,
  }).lean();

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  return request;
};

export const cancelCustomerRequest = async (
  customerId: string,
  requestId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    customerId,
  });

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  const cancellableStatuses = [
    REQUEST_STATUS.REQUESTED,
    REQUEST_STATUS.APPROVED,
    REQUEST_STATUS.SCHEDULED,
  ];

  if (!cancellableStatuses.includes(
    request.status as (typeof cancellableStatuses)[number]
  )) {
    throw new ApiError(
      400,
      "This request can no longer be cancelled."
    );
  }

  request.status = REQUEST_STATUS.CANCELLED;
  request.timeline.push({
    status: REQUEST_STATUS.CANCELLED,
    note: "Collection request cancelled by customer.",
    createdAt: new Date(),
  });

  await request.save();

  const cancelNotifications = [
    notifyAdmins({
      title: "Collection request cancelled",
      message: `Customer ${request.customerName} cancelled request ${request.requestNumber}.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: `/admin/requests/${String(request._id)}`,
      deduplicationKey: `req:${String(request._id)}:cancelled:admin`,
    }),
  ];

  if (request.assignedOperatorId) {
    cancelNotifications.push(
      notifySafe({
        recipientId: request.assignedOperatorId,
        recipientRole: USER_ROLES.OPERATOR,
        title: "Assigned request cancelled",
        message: `Request ${request.requestNumber} was cancelled by the customer.`,
        type: NOTIFICATION_TYPES.REQUEST_UPDATE,
        link: `/operator/requests/${String(request._id)}`,
        deduplicationKey: `req:${String(request._id)}:cancelled:operator`,
      })
    );
  }

  await Promise.all(cancelNotifications);

  return request;
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAdminRequests = async (query: Record<string, unknown> = {}) => {
  const filter: Record<string, unknown> = {};

  if (typeof query.status === "string" && query.status && query.status !== "ALL") {
    if (
      !Object.values(REQUEST_STATUS).includes(
        query.status as (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS]
      )
    ) {
      throw new ApiError(400, "Invalid request status filter.");
    }
    filter.status = query.status;
  }

  if (
    typeof query.paymentStatus === "string" &&
    query.paymentStatus &&
    query.paymentStatus !== "ALL"
  ) {
    if (
      !Object.values(PAYMENT_STATUS).includes(
        query.paymentStatus as (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS]
      )
    ) {
      throw new ApiError(400, "Invalid payment status filter.");
    }
    filter.paymentStatus = query.paymentStatus;
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { requestNumber: regex },
      { customerName: regex },
      { customerEmail: regex },
      { city: regex },
      { areaName: regex },
    ];
  }

  const sortOrder = query.sort === "oldest" ? 1 : -1;
  const { page, limit, skip } = parsePagination(query, 20, 100);

  const [items, total] = await Promise.all([
    CollectionRequest.find(filter)
      .sort({ createdAt: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    CollectionRequest.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const getAdminRequestById = async (requestId: string) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findById(requestId).lean();

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  const [recyclingRecords, payment] = await Promise.all([
    Recycling.find({ requestId }).sort({ categoryName: 1 }).lean(),
    Payment.findOne({ requestId }).lean(),
  ]);

  return {
    ...request,
    recyclingRecords,
    payment,
  };
};
