import gemini from "../../config/gemini.js";
import { ApiError } from "../../utils/ApiError.js";
import AI_SYSTEM_INSTRUCTION from "./ai.prompt.js";
import type { ChatInput } from "./ai.validation.js";

const AI_MODEL = "gemini-3.5-flash-lite";

export const generateChatReply = async (input: ChatInput): Promise<string> => {
  try {
    const response = await gemini.models.generateContent({
      model: AI_MODEL,
      contents: input.messages.map((message) => ({
        role: message.role,
        parts: [{ text: message.content }],
      })),
      config: {
        systemInstruction: AI_SYSTEM_INSTRUCTION,
        temperature: 0.4,
        maxOutputTokens: 800,
      },
    });

    const reply = response.text?.trim();

    if (!reply) {
      throw new ApiError(
        502,
        "The AI assistant could not generate a response. Please try again.",
      );
    }

    return reply;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    console.error("[EcoCycle AI] Gemini request failed:", error);

    throw new ApiError(
      502,
      "The AI assistant is temporarily unavailable. Please try again later.",
    );
  }
};
