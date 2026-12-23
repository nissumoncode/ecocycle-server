import { z } from "zod";

const recyclingCategorySchema = z.object({
  categoryId: z.string().trim().min(1),
  recyclableWeight: z.coerce.number().min(0).max(100000),
  nonRecyclableWeight: z.coerce.number().min(0).max(100000),
  recyclingCenterId: z.string().trim().min(1).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const createRecyclingSchema = z.object({
  categories: z
    .array(recyclingCategorySchema)
    .min(1)
    .max(30)
    .refine(
      (categories) =>
        new Set(categories.map((item) => item.categoryId)).size ===
        categories.length,
      { message: "Duplicate recycling categories are not allowed." }
    ),
});

export type CreateRecyclingInput = z.infer<
  typeof createRecyclingSchema
>;
