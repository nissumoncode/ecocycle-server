import { z } from "zod";

export const chatMessageSchema = z.object({
  role: z.enum(["user", "model"]),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(2000, "Each message must be 2000 characters or fewer."),
});

export const chatSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1, "At least one message is required.")
    .max(12, "A maximum of 12 conversation messages is allowed.")
    .refine(
      (messages) => messages[messages.length - 1]?.role === "user",
      "The latest conversation message must be from the user.",
    ),
});

export type ChatInput = z.infer<typeof chatSchema>;
