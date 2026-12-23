import type { RequestHandler } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { USER_ROLES, type UserRole } from "../constants/index.js";

const JWKS = createRemoteJWKSet(
  new URL(`${env.BETTER_AUTH_URL}/api/auth/jwks`)
);

const authMiddleware: RequestHandler = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      throw new ApiError(401, "Authentication token is required");
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      throw new ApiError(401, "Invalid authentication token");
    }

    const { payload } = await jwtVerify(token, JWKS, {
      issuer: env.BETTER_AUTH_URL,
      audience: env.BETTER_AUTH_URL,
    });

    const { id, email, role } = payload;
    const validRoles = Object.values(USER_ROLES);

    if (
      typeof id !== "string" ||
      typeof email !== "string" ||
      typeof role !== "string" ||
      !validRoles.includes(role as UserRole)
    ) {
      throw new ApiError(401, "Invalid token payload");
    }

    req.user = {
      id,
      email,
      role: role as UserRole,
    };

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }

    next(new ApiError(401, "Invalid or expired authentication token"));
  }
};

export default authMiddleware;
