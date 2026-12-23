import { z } from "zod";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s()-]{10,20}$/, "Please provide a valid phone number.")
      .optional(),
    image: z
      .string()
      .trim()
      .url("Invalid image URL.")
      .refine(
        (val) => val.startsWith("https://") || val.startsWith("http://"),
        "Image URL must start with http:// or https://."
      )
      .optional(),
  });
