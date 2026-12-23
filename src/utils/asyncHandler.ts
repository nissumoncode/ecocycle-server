import type { RequestHandler } from "express";

type AsyncController = (
  ...args: Parameters<RequestHandler>
) => Promise<unknown>;

const asyncHandler = (fn: AsyncController): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export default asyncHandler;
