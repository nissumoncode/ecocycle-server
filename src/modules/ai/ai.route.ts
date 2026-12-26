import { Router } from "express";
import { aiRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import { chatWithAI } from "./ai.controller.js";
import { chatSchema } from "./ai.validation.js";

const router = Router();

router.post("/chat", aiRateLimiter, validate(chatSchema), chatWithAI);

export default router;
