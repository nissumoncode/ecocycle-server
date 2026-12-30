import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  deleteCloudinaryImage,
  uploadImageBuffer,
} from "../../utils/cloudinaryUpload.js";
import {
  getUserProfile,
  getUserProfileImagePublicId,
  updateUserProfile,
} from "./profile.service.js";

export const getProfileController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const profile = await getUserProfile(req.user.id);

    res.status(200).json({
      success: true,
      message: "Profile retrieved successfully.",
      data: profile,
    });
  }
);

export const updateProfileController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, "Authentication required.");

    const { name, phoneNumber, image } = req.body ?? {};

    const input = {
      name,
      phoneNumber,
      image,
    } as {
      name?: string;
      phoneNumber?: string;
      image?: string;
      imagePublicId?: string | null;
    };

    // Keep this user's previous Cloudinary asset ID for safe cleanup.
    const previousPublicId = await getUserProfileImagePublicId(req.user.id);

    let uploaded: { url: string; publicId: string } | undefined;

    if (req.file) {
      uploaded = await uploadImageBuffer(
        req.file,
        "ecocycle/profiles",
        "Unable to upload profile image. Please try again."
      );
      input.image = uploaded.url;
      input.imagePublicId = uploaded.publicId;
    } else if (input.image !== undefined) {
      // A manually supplied URL is not an owned Cloudinary upload.
      input.imagePublicId = null;
    }

    if (
      input.name === undefined &&
      input.phoneNumber === undefined &&
      input.image === undefined
    ) {
      throw new ApiError(400, "At least one profile field or image is required.");
    }

    try {
      const profile = await updateUserProfile(req.user.id, input);

      if (
        uploaded &&
        previousPublicId &&
        previousPublicId !== uploaded.publicId
      ) {
        await deleteCloudinaryImage(previousPublicId);
      }

      res.status(200).json({
        success: true,
        message: "Profile updated successfully.",
        data: profile,
      });
    } catch (error) {
      if (uploaded) {
        await deleteCloudinaryImage(uploaded.publicId);
      }
      throw error;
    }
  }
);
