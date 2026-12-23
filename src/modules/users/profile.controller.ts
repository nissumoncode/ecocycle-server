import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  deleteCloudinaryImage,
  uploadImageBuffer,
} from "../../utils/cloudinaryUpload.js";
import { getUserProfile, updateUserProfile } from "./profile.service.js";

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

    const input = { ...(req.body ?? {}) } as {
      name?: string;
      phoneNumber?: string;
      image?: string;
    };

    // Ensure profile exists before uploading an image.
    await getUserProfile(req.user.id);

    let uploaded: { url: string; publicId: string } | undefined;

    if (req.file) {
      uploaded = await uploadImageBuffer(
        req.file,
        "ecocycle/profiles",
        "Unable to upload profile image. Please try again."
      );
      input.image = uploaded.url;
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
