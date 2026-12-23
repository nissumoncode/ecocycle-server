import type { ErrorRequestHandler } from "express";
import { MulterError } from "multer";
import mongoose from "mongoose";
import { env } from "../config/env.js";

const globalErrorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  let statusCode =
    typeof error?.statusCode === "number" ? error.statusCode : 500;
  let message =
    error instanceof Error ? error.message : "Internal Server Error";

  if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid identifier for field "${error.path}".`;
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    const details = Object.values(error.errors)
      .map((item) => item.message)
      .join(" ");
    message = details || "Validation failed.";
  } else if (error instanceof MulterError) {
    statusCode = 400;
    if (error.code === "LIMIT_FILE_SIZE") {
      message = "Uploaded image exceeds the 5 MB limit.";
    } else if (error.code === "LIMIT_FILE_COUNT") {
      message = "Too many uploaded files.";
    } else {
      message = error.message || "File upload error.";
    }
  } else if (
    typeof error?.code === "number" &&
    error.code === 11000
  ) {
    statusCode = 409;
    const fields = Object.keys(error.keyPattern ?? {});
    message = fields.length
      ? `A record with this ${fields.join(", ")} already exists.`
      : "Duplicate record conflict.";
  }

  if (statusCode >= 500) {
    console.error(`[${req.method} ${req.originalUrl}]`, error);
    if (env.NODE_ENV === "production") {
      message = "Internal Server Error";
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
  });
};

export default globalErrorHandler;
