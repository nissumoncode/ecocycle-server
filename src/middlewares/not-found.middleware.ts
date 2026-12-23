import type { RequestHandler } from "express";

const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
    path: req.originalUrl,
  });
};

export default notFoundHandler;
