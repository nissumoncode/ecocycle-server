import { z } from "zod";

const booleanPreprocess = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
  }
  return value;
}, z.boolean());

const examplesPreprocess = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fall through to comma split
      }
    }
    return trimmed
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value;
}, z.array(z.string().trim().min(1).max(80)).max(25));

const httpUrlSchema = z
  .string()
  .trim()
  .url("Invalid image URL.")
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "Image URL must start with http:// or https://."
  );

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional(),
  unitPrice: z.coerce.number().min(0),
  imageUrl: httpUrlSchema.optional(),
  examples: examplesPreprocess.optional(),
  isActive: booleanPreprocess.optional(),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  unitPrice: z.coerce.number().min(0).optional(),
  imageUrl: httpUrlSchema.optional(),
  examples: examplesPreprocess.optional(),
  isActive: booleanPreprocess.optional(),
});
