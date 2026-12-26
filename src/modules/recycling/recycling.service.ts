import { Types } from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import {
  PAYMENT_STATUS,
  PROCESSING_STATUS,
  REQUEST_STATUS,
  USER_ROLES,
} from "../../constants/index.js";
import CollectionRequest from "../requests/request.model.js";
import RecyclingCenter from "../recycling-centers/recycling-center.model.js";
import Recycling from "./recycling.model.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination.js";
import { notifyAdmins, notifySafe } from "../notifications/notification.service.js";
import { NOTIFICATION_TYPES } from "../notifications/notification.model.js";
import type { CreateRecyclingInput } from "./recycling.validation.js";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getOperatorRecyclingQueue = async (
  operatorId: string,
  query: Record<string, unknown> = {}
) => {
  const filter: Record<string, unknown> = {
    assignedOperatorId: operatorId,
    status: { $in: [REQUEST_STATUS.PAID, REQUEST_STATUS.COMPLETED] },
    paymentStatus: PAYMENT_STATUS.PAID,
  };

  if (typeof query.status === "string" && query.status && query.status !== "ALL") {
    if (
      query.status !== REQUEST_STATUS.PAID &&
      query.status !== REQUEST_STATUS.COMPLETED
    ) {
      throw new ApiError(400, "Invalid recycling queue status filter.");
    }
    filter.status = query.status;
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { requestNumber: regex },
      { customerName: regex },
      { city: regex },
      { areaName: regex },
    ];
  }

  const sortOrder =
    query.sort === "oldest"
      ? { updatedAt: 1 as const, _id: 1 as const }
      : query.sort === "request-asc"
        ? { requestNumber: 1 as const, _id: 1 as const }
        : query.sort === "request-desc"
          ? { requestNumber: -1 as const, _id: 1 as const }
          : { updatedAt: -1 as const, _id: -1 as const };

  const { page, limit, skip } = parsePagination(query, 10, 100);

  const [requests, total] = await Promise.all([
    CollectionRequest.find(filter)
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
    CollectionRequest.countDocuments(filter),
  ]);

  const requestIds = requests.map((req) => String(req._id));

  const records = requestIds.length
    ? await Recycling.find({ requestId: { $in: requestIds } }).lean()
    : [];

  const recordsByRequest = new Map<string, typeof records>();
  for (const record of records) {
    const existing = recordsByRequest.get(record.requestId) ?? [];
    existing.push(record);
    recordsByRequest.set(record.requestId, existing);
  }

  const items = requests.map((req) => ({
    ...req,
    recyclingRecords: recordsByRequest.get(String(req._id)) ?? [],
  }));

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const getRecyclingByRequestId = async (
  requestId: string,
  requester: { id: string; role: string }
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findById(requestId).lean();

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  const isOwner =
    requester.role === USER_ROLES.CUSTOMER &&
    request.customerId === requester.id;
  const isAssignedOperator =
    requester.role === USER_ROLES.OPERATOR &&
    request.assignedOperatorId === requester.id;
  const isAdmin = requester.role === USER_ROLES.ADMIN;

  if (!isOwner && !isAssignedOperator && !isAdmin) {
    throw new ApiError(403, "You do not have access to this recycling record.");
  }

  const records = await Recycling.find({ requestId }).sort({ categoryName: 1 }).lean();

  return {
    requestId,
    requestNumber: request.requestNumber,
    status: request.status,
    records,
  };
};

export const saveRecyclingRecords = async (
  operatorId: string,
  requestId: string,
  input: CreateRecyclingInput
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    assignedOperatorId: operatorId,
  });

  if (!request) {
    throw new ApiError(404, "Assigned collection request not found.");
  }

  if (
    request.status !== REQUEST_STATUS.PAID ||
    request.paymentStatus !== PAYMENT_STATUS.PAID
  ) {
    throw new ApiError(
      400,
      "Recycling can only be recorded after customer payment is verified."
    );
  }

  // Validate active recycling centers if provided
  const centerIds = [
    ...new Set(
      input.categories
        .map((item) => item.recyclingCenterId)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const centerMap = new Map<string, string>();
  if (centerIds.length > 0) {
    const invalidId = centerIds.find((id) => !Types.ObjectId.isValid(id));
    if (invalidId) {
      throw new ApiError(400, "Invalid recycling center ID.");
    }

    const centers = await RecyclingCenter.find({
      _id: { $in: centerIds },
      isActive: true,
    }).lean();

    if (centers.length !== centerIds.length) {
      throw new ApiError(
        400,
        "One or more selected recycling centers are unavailable or inactive."
      );
    }

    for (const center of centers) {
      centerMap.set(String(center._id), center.name);
    }
  }

  const savedRecords = [];

  for (const item of input.categories) {
    const category = request.categories.find(
      (cat) => cat.categoryId === item.categoryId
    );

    if (!category) {
      throw new ApiError(
        400,
        `Category ID ${item.categoryId} does not belong to this collection request.`
      );
    }

    const actualWeight = Number((category.actualWeight ?? 0).toFixed(2));
    const recyclableWeight = Number(item.recyclableWeight.toFixed(2));
    const nonRecyclableWeight = Number(item.nonRecyclableWeight.toFixed(2));
    const sum = Number((recyclableWeight + nonRecyclableWeight).toFixed(2));

    if (Math.abs(sum - actualWeight) > 0.01) {
      throw new ApiError(
        400,
        `For ${category.categoryName}, recyclable (${recyclableWeight} kg) + non-recyclable (${nonRecyclableWeight} kg) must equal actual collected weight (${actualWeight} kg).`
      );
    }

    const centerName = item.recyclingCenterId
      ? centerMap.get(item.recyclingCenterId)
      : undefined;

    const record = await Recycling.findOneAndUpdate(
      {
        requestId: String(request._id),
        categoryId: category.categoryId,
      },
      {
        $set: {
          requestId: String(request._id),
          requestNumber: request.requestNumber,
          customerId: request.customerId,
          operatorId,
          categoryId: category.categoryId,
          categoryName: category.categoryName,
          actualWeight,
          recyclableWeight,
          nonRecyclableWeight,
          ...(item.recyclingCenterId
            ? { recyclingCenterId: item.recyclingCenterId }
            : { recyclingCenterId: undefined }),
          ...(centerName
            ? { recyclingCenterName: centerName }
            : { recyclingCenterName: undefined }),
          ...(item.notes !== undefined ? { notes: item.notes } : {}),
          status: PROCESSING_STATUS.PROCESSED,
          processedBy: operatorId,
          processedAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    savedRecords.push(record);
  }

  // Build concise summary on request for easy customer/admin display
  const allRecords = await Recycling.find({
    requestId: String(request._id),
  }).lean();

  const totalRecyclable = Number(
    allRecords.reduce((sum, r) => sum + r.recyclableWeight, 0).toFixed(2)
  );
  const totalNonRecyclable = Number(
    allRecords.reduce((sum, r) => sum + r.nonRecyclableWeight, 0).toFixed(2)
  );

  request.recyclingSummary = `Processed ${allRecords.length}/${request.categories.length} categories: ${totalRecyclable} kg recyclable, ${totalNonRecyclable} kg non-recyclable.`;
  await request.save();

  return allRecords;
};

export const completeRecycledRequest = async (
  operatorId: string,
  requestId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    assignedOperatorId: operatorId,
  });

  if (!request) {
    throw new ApiError(404, "Assigned collection request not found.");
  }

  if (
    request.status !== REQUEST_STATUS.PAID ||
    request.paymentStatus !== PAYMENT_STATUS.PAID
  ) {
    throw new ApiError(
      400,
      "Only paid collection requests can be marked as completed."
    );
  }

  const records = await Recycling.find({
    requestId: String(request._id),
  }).lean();

  const processedCategoryIds = new Set(
    records
      .filter((record) => record.status === PROCESSING_STATUS.PROCESSED)
      .map((record) => record.categoryId)
  );

  const missingCategories = request.categories.filter(
    (category) => !processedCategoryIds.has(category.categoryId)
  );

  if (missingCategories.length > 0) {
    throw new ApiError(
      400,
      `All waste categories must be processed before completing. Remaining: ${missingCategories
        .map((c) => c.categoryName)
        .join(", ")}.`
    );
  }

  const totalRecyclable = Number(
    records.reduce((sum, r) => sum + r.recyclableWeight, 0).toFixed(2)
  );
  const totalNonRecyclable = Number(
    records.reduce((sum, r) => sum + r.nonRecyclableWeight, 0).toFixed(2)
  );

  request.status = REQUEST_STATUS.COMPLETED;
  request.recyclingSummary = `Completed recycling: ${totalRecyclable} kg recyclable, ${totalNonRecyclable} kg non-recyclable.`;
  request.timeline.push({
    status: REQUEST_STATUS.COMPLETED,
    note: `Recycling completed (${totalRecyclable} kg recyclable, ${totalNonRecyclable} kg non-recyclable).`,
    createdAt: new Date(),
  });

  await request.save();

  await notifySafe({
    recipientId: request.customerId,
    recipientRole: USER_ROLES.CUSTOMER,
    title: "Recycling completed",
    message: `Your request ${request.requestNumber} is completed. ${totalRecyclable} kg was recycled and ${totalNonRecyclable} kg was non-recyclable.`,
    type: NOTIFICATION_TYPES.REQUEST_UPDATE,
    link: `/dashboard/requests/${String(request._id)}`,
    deduplicationKey: `req:${String(request._id)}:completed`,
  });

  await notifyAdmins({
    title: "Collection request completed",
    message: `Request ${request.requestNumber} has been marked as COMPLETED after recycling processing.`,
    type: NOTIFICATION_TYPES.REQUEST_UPDATE,
    link: `/admin/requests/${String(request._id)}`,
    deduplicationKey: `req:${String(request._id)}:completed:admin`,
  });

  return request;
};
