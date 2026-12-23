import type { RequestHandler } from "express";
import type { UserRole } from "../constants/roles.js";
import { ApiError } from "../utils/ApiError.js";

const authorizeRoles = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(403, "You do not have permission to access this resource"),
      );
    }

    next();
  };
};

export default authorizeRoles;
