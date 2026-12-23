import { z } from "zod";

export const updateOperatorSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s()-]{10,20}$/, "Please provide a valid phone number.")
      .optional(),
    banned: z.boolean().optional(),
    banReason: z.string().trim().max(300).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required.",
  });
