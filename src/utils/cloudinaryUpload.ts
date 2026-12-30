import type { UploadApiResponse } from "cloudinary";
import cloudinary from "../config/cloudinary.js";
import { ApiError } from "./ApiError.js";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const detectImageMimeType = (buffer: Buffer): string | null => {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

export interface UploadedImageResult {
  url: string;
  publicId: string;
}

export const uploadImageBuffer = async (
  file: Express.Multer.File,
  folder: string,
  errorMessage = "Unable to upload image. Please try again."
): Promise<UploadedImageResult> => {
  if (!file?.buffer || file.buffer.length === 0) {
    throw new ApiError(400, "An image file is required.");
  }

  if (file.buffer.length > MAX_IMAGE_SIZE || file.size > MAX_IMAGE_SIZE) {
    throw new ApiError(400, "Uploaded image exceeds the 5 MB limit.");
  }

  const actualMimeType = detectImageMimeType(file.buffer);

  if (!actualMimeType) {
    throw new ApiError(400, "Invalid image file. Only JPEG, PNG and WEBP are allowed.");
  }

  if (file.mimetype !== actualMimeType) {
    throw new ApiError(400, "Image content does not match its declared file type.");
  }

  try {
    return await new Promise<UploadedImageResult>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: "image",
        },
        (error, result: UploadApiResponse | undefined) => {
          if (error) {
            reject(error);
            return;
          }

          if (!result?.secure_url || !result.public_id) {
            reject(new Error("Cloudinary did not return an image URL."));
            return;
          }

          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        }
      );

      stream.end(file.buffer);
    });
  } catch {
    throw new ApiError(502, errorMessage);
  }
};


export const deleteCloudinaryImage = async (
  publicId?: string | null
): Promise<void> => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch (error) {
    console.error("Failed to delete Cloudinary image:", publicId, error);
  }
};