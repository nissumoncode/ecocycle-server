import { ApiError } from "../../utils/ApiError.js";
import { findUserImagePublicIdById, findUserById, updateUserById } from "../../utils/userLookup.js";

export const getUserProfile = async (userId: string) => {
  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(404, "User profile not found.");
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phoneNumber: user.phoneNumber,
    image: user.image,
    createdAt: user.createdAt,
  };
};

export const getUserProfileImagePublicId = async (
  userId: string
): Promise<string | null> => {
  const user = await findUserImagePublicIdById(userId);

  if (!user) {
    throw new ApiError(404, "User profile not found.");
  }

  return user.imagePublicId;
};

export const updateUserProfile = async (
  userId: string,
  input: {
    name?: string;
    phoneNumber?: string;
    image?: string;
    imagePublicId?: string | null;
  }
) => {
  const update: Record<string, unknown> = {};

  if (input.name !== undefined) update.name = input.name;
  if (input.phoneNumber !== undefined) update.phoneNumber = input.phoneNumber;
  if (input.image !== undefined) update.image = input.image;
  if (input.imagePublicId !== undefined) {
    update.imagePublicId = input.imagePublicId;
  }

  if (Object.keys(update).length === 0) {
    throw new ApiError(400, "At least one profile field is required.");
  }

  const updated = await updateUserById(userId, update);

  if (!updated) {
    throw new ApiError(404, "User profile not found.");
  }

  return {
    id: updated.id,
    name: updated.name,
    email: updated.email,
    role: updated.role,
    phoneNumber: updated.phoneNumber,
    image: updated.image,
    createdAt: updated.createdAt,
  };
};

// Backwards-compatible aliases
export const getCustomerProfile = getUserProfile;
export const updateCustomerProfile = updateUserProfile;
