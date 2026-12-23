import { z } from "zod";

const httpUrlSchema = z
  .string()
  .trim()
  .url("Invalid image URL.")
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "Image URL must start with http:// or https://."
  );

export const createRequestSchema = z.object({
  categories: z
    .array(
      z.object({
        categoryId: z.string().min(1),
        estimatedWeight: z.coerce.number().positive().max(100000),
        description: z.string().max(1000).optional(),
        imageUrl: httpUrlSchema.optional().or(z.literal("")),
      })
    )
    .min(1)
    .max(30),

  pickupAddress: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(100),
  areaId: z.string().min(1),
  preferredDate: z.string().min(1),
  timeSlot: z.string().trim().min(2).max(100),
  instructions: z.string().max(1000).optional(),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
