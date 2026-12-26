import type { RequestHandler } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { generateChatReply } from "./ai.service.js";
import type { ChatInput } from "./ai.validation.js";

export const chatWithAI: RequestHandler = asyncHandler(async (req, res) => {
  const input = req.body as ChatInput;
  const reply = await generateChatReply(input);

  res.status(200).json({
    success: true,
    message: "AI response generated successfully.",
    data: {
      reply,
    },
  });
});
