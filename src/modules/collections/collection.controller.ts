import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  deleteCloudinaryImage,
  uploadImageBuffer,
} from "../../utils/cloudinaryUpload.js";
import {
  assignOperatorToRequest,
  reassignOperatorToRequest,
  rejectCollectionRequest,
  getOperatorAssignments,
  getOperatorAssignmentById,
  validateOperatorCollectionUpdate,
  updateOperatorCollection,
} from "./collection.service.js";
import type { UpdateCollectionStatusInput } from "./collection.validation.js";

export const assignOperatorController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await assignOperatorToRequest(
      requestId,
      req.body.operatorId
    );

    res.status(200).json({
      success: true,
      message: "Operator assigned successfully.",
      data: request,
    });
  }
);

export const reassignOperatorController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await reassignOperatorToRequest(
      requestId,
      req.body.operatorId
    );

    res.status(200).json({
      success: true,
      message: "Operator reassigned successfully.",
      data: request,
    });
  }
);

export const rejectRequestController = asyncHandler(
  async (req: Request, res: Response) => {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await rejectCollectionRequest(
      requestId,
      req.body.rejectionReason
    );

    res.status(200).json({
      success: true,
      message: "Collection request rejected successfully.",
      data: request,
    });
  }
);

export const getOperatorAssignmentsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Operator authentication required.");
    }

    const result = await getOperatorAssignments(req.user.id, {
      status: req.query.status,
      search: req.query.search,
      sort: req.query.sort,
      page: req.query.page,
      limit: req.query.limit,
      collectionView: req.query.collectionView,
    });

    res.status(200).json({
      success: true,
      message: "Assigned collection requests retrieved successfully.",
      data: result,
    });
  }
);

export const getOperatorAssignmentDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Operator authentication required.");
    }

    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const request = await getOperatorAssignmentById(
      req.user.id,
      requestId
    );

    res.status(200).json({
      success: true,
      message: "Assigned collection request details retrieved successfully.",
      data: request,
    });
  }
);

export const updateOperatorCollectionController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user?.id) {
      throw new ApiError(401, "Operator authentication required.");
    }

    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new ApiError(400, "Invalid collection request ID.");
    }

    const input = req.body as UpdateCollectionStatusInput;

    if (req.file && input.status !== "COLLECTED") {
      throw new ApiError(
        400,
        "Collection proof image can only be uploaded after collection."
      );
    }

    // Validate request ownership, status transition, and weights BEFORE uploading to Cloudinary.
    const preloadedRequest = await validateOperatorCollectionUpdate(
      req.user.id,
      requestId,
      input
    );

    let uploadedProof: { url: string; publicId: string } | undefined;

    if (req.file && input.status === "COLLECTED") {
      uploadedProof = await uploadImageBuffer(
        req.file,
        "ecocycle/collection-proofs",
        "Unable to upload collection proof image. Please try again."
      );
    }

    try {
      const request = await updateOperatorCollection(
        req.user.id,
        requestId,
        {
          ...input,
          ...(uploadedProof ? { collectionProofImage: uploadedProof.url } : {}),
        },
        preloadedRequest
      );

      res.status(200).json({
        success: true,
        message: "Collection progress updated successfully.",
        data: request,
      });
    } catch (error) {
      if (uploadedProof) {
        await deleteCloudinaryImage(uploadedProof.publicId);
      }
      throw error;
    }
  }
);
