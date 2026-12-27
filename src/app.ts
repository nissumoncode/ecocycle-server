import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { toNodeHandler } from "better-auth/node";

import corsMiddleware from "./config/cors.js";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import router from "./routes/index.js";
import { stripeWebhookController } from "./modules/payments/stripe-webhook.controller.js";
import { generalRateLimiter, loginRateLimiter, registrationRateLimiter } from "./middlewares/rate-limit.middleware.js";

import notFoundHandler from "./middlewares/not-found.middleware.js";
import globalErrorHandler from "./middlewares/error.middleware.js";

const app = express();

app.use(express.static("public"));

// Security headers & logging
app.use(helmet());
if (env.NODE_ENV !== "test") {
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
}

// CORS
app.use(corsMiddleware);

// Better Auth rate limits
app.post("/api/auth/sign-in/email", loginRateLimiter);
app.post("/api/auth/sign-up/email", registrationRateLimiter);

// Better Auth
app.all("/api/auth/*splat", toNodeHandler(auth));

// Stripe Webhook - must run before express.json() and rate limiting
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookController
);

// Rate limiter for general API routes (relaxed in development via limiter config)
if (env.NODE_ENV === "production") {
  app.use("/api", generalRateLimiter);
}

// Body Parser
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// API Routes
app.use("/api", router);

// 404 Not Found
app.use(notFoundHandler);

// Global Error Handler
app.use(globalErrorHandler);

export default app;
