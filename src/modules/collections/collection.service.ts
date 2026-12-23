import { Types } from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { REQUEST_STATUS, USER_ROLES } from "../../constants/index.js";
import { findActiveOperatorById } from "../../utils/userLookup.js";
import { notifySafe } from "../notifications/notification.service.js";
import { NOTIFICATION_TYPES } from "../notifications/notification.model.js";
import CollectionRequest from "../requests/request.model.js";
import type { UpdateCollectionStatusInput } from "./collection.validation.js";

export const assignOperatorToRequest = async (
  requestId: string,
  operatorId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const operator = await findActiveOperatorById(operatorId);

  if (!operator || !operator.name) {
    throw new ApiError(404, "Active operator not found.");
  }

  const request = await CollectionRequest.findById(requestId);

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  if (
    request.status !== REQUEST_STATUS.REQUESTED &&
    request.status !== REQUEST_STATUS.APPROVED
  ) {
    throw new ApiError(
      400,
      "An operator can only be assigned to a requested or approved collection."
    );
  }

  request.assignedOperatorId = operator.id;
  request.assignedOperatorName = operator.name;
  request.status = REQUEST_STATUS.APPROVED;

  request.timeline.push({
    status: REQUEST_STATUS.APPROVED,
    note: `Collection request assigned to operator ${operator.name} by Admin.`,
    createdAt: new Date(),
  });

  await request.save();

  return request;
};

export const getOperatorAssignments = async (
  operatorId: string,
  status?: string
) => {
  const query: Record<string, unknown> = {
    assignedOperatorId: operatorId,
  };

  if (status) {
    if (
      !Object.values(REQUEST_STATUS).includes(
        status as (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS]
      )
    ) {
      throw new ApiError(400, "Invalid request status filter.");
    }

    query.status = status;
  }

  return CollectionRequest.find(query)
    .sort({ preferredDate: 1, createdAt: -1 })
    .lean();
};

export const getOperatorAssignmentById = async (
  operatorId: string,
  requestId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findOne({
    _id: requestId,
    assignedOperatorId: operatorId,
  }).lean();

  if (!request) {
    throw new ApiError(404, "Assigned collection request not found.");
  }

  return request;
};

export const validateOperatorCollectionUpdate = async (
  operatorId: string,
  requestId: string,
  input: UpdateCollectionStatusInput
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

  if (input.status === REQUEST_STATUS.SCHEDULED) {
    if (request.status !== REQUEST_STATUS.APPROVED) {
      throw new ApiError(
        400,
        "Only approved collection requests can be scheduled."
      );
    }

    if (!input.scheduledPickupDate || !input.scheduledPickupTime) {
      throw new ApiError(
        400,
        "Confirmed pickup date and time are required."
      );
    }
  }

  if (input.status === REQUEST_STATUS.COLLECTED) {
    if (request.status !== REQUEST_STATUS.SCHEDULED) {
      throw new ApiError(
        400,
        "Only scheduled collection requests can be marked as collected."
      );
    }

    if (!input.actualWeights || input.actualWeights.length === 0) {
      throw new ApiError(
        400,
        "Actual weight for every waste category is required."
      );
    }

    const submittedIds = input.actualWeights.map((item) => item.categoryId);

    if (new Set(submittedIds).size !== submittedIds.length) {
      throw new ApiError(400, "Duplicate category weights are not allowed.");
    }

    if (submittedIds.length !== request.categories.length) {
      throw new ApiError(
        400,
        "Actual weights must be provided for every requested category."
      );
    }

    for (const category of request.categories) {
      const submitted = input.actualWeights.find(
        (item) => item.categoryId === category.categoryId
      );

      if (!submitted) {
        throw new ApiError(
          400,
          `Actual weight missing for category: ${category.categoryName}.`
        );
      }

      if (
        !Number.isFinite(submitted.actualWeight) ||
        submitted.actualWeight <= 0
      ) {
        throw new ApiError(
          400,
          `Invalid actual weight for category: ${category.categoryName}.`
        );
      }
    }
  }

  return request;
};

export const updateOperatorCollection = async (
  operatorId: string,
  requestId: string,
  input: UpdateCollectionStatusInput & { collectionProofImage?: string },
  preloadedRequest?: Awaited<ReturnType<typeof validateOperatorCollectionUpdate>>
) => {
  const request =
    preloadedRequest ??
    (await validateOperatorCollectionUpdate(operatorId, requestId, input));

  const filter = {
    _id: request._id,
    assignedOperatorId: operatorId,
    status:
      input.status === REQUEST_STATUS.SCHEDULED
        ? REQUEST_STATUS.APPROVED
        : REQUEST_STATUS.SCHEDULED,
  };

  const setFields: Record<string, unknown> = {};
  const timelineEntries: Array<{
    status: string;
    note: string;
    createdAt: Date;
  }> = [];

  if (input.status === REQUEST_STATUS.SCHEDULED) {
    if (!input.scheduledPickupDate || !input.scheduledPickupTime) {
      throw new ApiError(400, "Confirmed pickup date and time are required.");
    }

    const scheduledAt = new Date();

    setFields.scheduledPickupDate = input.scheduledPickupDate;
    setFields.scheduledPickupTime = input.scheduledPickupTime;
    setFields.status = REQUEST_STATUS.SCHEDULED;

    timelineEntries.push({
      status: REQUEST_STATUS.SCHEDULED,
      note: `Collection scheduled for ${input.scheduledPickupDate.toISOString().slice(0, 10)} at ${input.scheduledPickupTime}.`,
      createdAt: scheduledAt,
    });
  }

  if (input.status === REQUEST_STATUS.COLLECTED) {
    if (!input.actualWeights || input.actualWeights.length === 0) {
      throw new ApiError(400, "Actual weight for every waste category is required.");
    }

    const submittedIds = input.actualWeights.map((item) => item.categoryId);

    if (new Set(submittedIds).size !== submittedIds.length) {
      throw new ApiError(400, "Duplicate category weights are not allowed.");
    }

    if (submittedIds.length !== request.categories.length) {
      throw new ApiError(
        400,
        "Actual weights must be provided for every requested category."
      );
    }

    let totalActualWeight = 0;
    let calculatedFinalFee = 0;

    const updatedCategories = request.categories.map((category) => {
      const submitted = input.actualWeights!.find(
        (item) => item.categoryId === category.categoryId
      );

      if (!submitted) {
        throw new ApiError(
          400,
          `Actual weight missing for category: ${category.categoryName}.`
        );
      }

      if (
        !Number.isFinite(submitted.actualWeight) ||
        submitted.actualWeight <= 0
      ) {
        throw new ApiError(
          400,
          `Invalid actual weight for category: ${category.categoryName}.`
        );
      }

      if (
        !Number.isFinite(category.unitPrice) ||
        category.unitPrice < 0
      ) {
        throw new ApiError(
          400,
          `Invalid saved unit price for category: ${category.categoryName}.`
        );
      }

      const categoryFinalFee = Number(
        (submitted.actualWeight * category.unitPrice).toFixed(2)
      );

      totalActualWeight += submitted.actualWeight;
      calculatedFinalFee += categoryFinalFee;

      return {
        ...category,
        actualWeight: submitted.actualWeight,
      };
    });

    totalActualWeight = Number(totalActualWeight.toFixed(2));
    calculatedFinalFee = Number(calculatedFinalFee.toFixed(2));

    if (
      !Number.isFinite(totalActualWeight) ||
      !Number.isFinite(calculatedFinalFee)
    ) {
      throw new ApiError(400, "The calculated collection amount is invalid.");
    }

    const collectedAt = new Date();

    setFields.categories = updatedCategories;
    setFields.actualWeight = totalActualWeight;
    setFields.finalFee = calculatedFinalFee;
    setFields.collectionDate = collectedAt;
    setFields.status = REQUEST_STATUS.AWAITING_PAYMENT;

    if (input.collectionProofImage) {
      setFields.collectionProofImage = input.collectionProofImage;
    }

    timelineEntries.push(
      {
        status: REQUEST_STATUS.COLLECTED,
        note: `Collection completed. Total actual weight: ${totalActualWeight} kg.`,
        createdAt: collectedAt,
      },
      {
        status: REQUEST_STATUS.AWAITING_PAYMENT,
        note: `Final collection fee calculated: $${calculatedFinalFee.toFixed(2)}. Awaiting customer payment.`,
        createdAt: new Date(),
      }
    );
  }

  if (input.operatorNotes !== undefined) {
    setFields.operatorNotes = input.operatorNotes;
  }

  if (input.recyclingSummary !== undefined) {
    setFields.recyclingSummary = input.recyclingSummary;
  }

  const updatedRequest = await CollectionRequest.findOneAndUpdate(
    filter,
    {
      $set: setFields,
      $push: {
        timeline: {
          $each: timelineEntries,
        },
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!updatedRequest) {
    throw new ApiError(
      409,
      "This collection request has already been updated or is no longer assigned to you. Please refresh and try again."
    );
  }

  const requestLink = `/dashboard/requests/${String(updatedRequest._id)}`;

  if (input.status === REQUEST_STATUS.SCHEDULED) {
    await notifySafe({
      recipientId: updatedRequest.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      title: "Collection pickup scheduled",
      message: `Your collection request ${updatedRequest.requestNumber} has been scheduled for ${updatedRequest.scheduledPickupDate?.toISOString().slice(0, 10)} at ${updatedRequest.scheduledPickupTime}.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: requestLink,
      deduplicationKey: `collection:${String(updatedRequest._id)}:scheduled`,
    });
  }

  if (input.status === REQUEST_STATUS.COLLECTED) {
    await notifySafe({
      recipientId: updatedRequest.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      title: "Collection completed - payment required",
      message: `Your collection request ${updatedRequest.requestNumber} has been collected. Actual weight: ${updatedRequest.actualWeight} kg. Final fee: $${updatedRequest.finalFee?.toFixed(2)}. Please complete your payment.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: requestLink,
      deduplicationKey: `collection:${String(updatedRequest._id)}:awaiting-payment`,
    });
  }

  return updatedRequest;
};
export const reassignOperatorToRequest = async (
  requestId: string,
  operatorId: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const request = await CollectionRequest.findById(requestId);

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  if (request.status !== REQUEST_STATUS.APPROVED) {
    throw new ApiError(
      400,
      "Only approved collection requests can be reassigned."
    );
  }

  if (!request.assignedOperatorId) {
    throw new ApiError(
      400,
      "This request has no assigned operator. Use the assign action instead."
    );
  }

  const previousOperatorId = request.assignedOperatorId;
  const previousOperatorName = request.assignedOperatorName ?? "Previous operator";

  const operator = await findActiveOperatorById(operatorId);

  if (!operator || !operator.name) {
    throw new ApiError(404, "Active operator not found.");
  }

  if (operator.id === previousOperatorId) {
    throw new ApiError(400, "This operator is already assigned to the request.");
  }

  request.assignedOperatorId = operator.id;
  request.assignedOperatorName = operator.name;

  request.timeline.push({
    status: REQUEST_STATUS.APPROVED,
    note: `Operator reassigned from ${previousOperatorName} to ${operator.name} by Admin.`,
    createdAt: new Date(),
  });

  await request.save();

  const requestLink = `/dashboard/requests/${String(request._id)}`;
  const operatorLink = `/operator/requests/${String(request._id)}`;

  await Promise.all([
    notifySafe({
      recipientId: request.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      title: "Collection operator updated",
      message: `The operator for your collection request ${request.requestNumber} has been changed.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: requestLink,
    }),
    notifySafe({
      recipientId: previousOperatorId,
      recipientRole: USER_ROLES.OPERATOR,
      title: "Collection assignment updated",
      message: `Request ${request.requestNumber} has been reassigned to another operator.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: operatorLink,
    }),
    notifySafe({
      recipientId: operator.id,
      recipientRole: USER_ROLES.OPERATOR,
      title: "New collection assignment",
      message: `Request ${request.requestNumber} has been assigned to you by Admin.`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: operatorLink,
    }),
  ]);

  return request;
};

// Admin: reject a request before collection starts.
export const rejectCollectionRequest = async (
  requestId: string,
  rejectionReason: string
) => {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new ApiError(400, "Invalid collection request ID.");
  }

  const reason =
    typeof rejectionReason === "string" ? rejectionReason.trim() : "";

  if (reason.length < 5 || reason.length > 1000) {
    throw new ApiError(
      400,
      "Rejection reason must contain between 5 and 1000 characters."
    );
  }

  const request = await CollectionRequest.findById(requestId);

  if (!request) {
    throw new ApiError(404, "Collection request not found.");
  }

  if (
    request.status !== REQUEST_STATUS.REQUESTED &&
    request.status !== REQUEST_STATUS.APPROVED
  ) {
    throw new ApiError(
      400,
      "Only requested or approved collection requests can be rejected."
    );
  }

  const previousOperatorId = request.assignedOperatorId;

  request.status = REQUEST_STATUS.REJECTED;
  request.rejectionReason = reason;

  // Remove the assignment so the rejected request no longer appears
  // in the previous operator's assignment list.
  request.set("assignedOperatorId", undefined);
  request.set("assignedOperatorName", undefined);

  request.timeline.push({
    status: REQUEST_STATUS.REJECTED,
    note: `Request rejected by Admin. Reason: ${reason}`,
    createdAt: new Date(),
  });

  await request.save();

  const requestLink = `/dashboard/requests/${String(request._id)}`;

  const notifications = [
    notifySafe({
      recipientId: request.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      title: "Collection request rejected",
      message: `Your collection request ${request.requestNumber} was rejected. Reason: ${reason}`,
      type: NOTIFICATION_TYPES.REQUEST_UPDATE,
      link: requestLink,
    }),
  ];

  if (previousOperatorId) {
    notifications.push(
      notifySafe({
        recipientId: previousOperatorId,
        recipientRole: USER_ROLES.OPERATOR,
        title: "Collection assignment cancelled",
        message: `Request ${request.requestNumber} was rejected by Admin and removed from your assignments.`,
        type: NOTIFICATION_TYPES.REQUEST_UPDATE,
        link: `/operator/requests`,
      })
    );
  }

  await Promise.all(notifications);

  return request;
};





