import { z } from "zod";

export const assignOperatorSchema = z.object({
  operatorId: z.string().trim().min(1),
});

export const rejectRequestSchema = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Please provide a clear rejection reason (at least 5 characters).")
    .max(1000),
});

const actualCategoryWeightSchema = z.object({
  categoryId: z.string().trim().min(1),
  actualWeight: z.coerce.number().positive().max(100000),
});

// Supports both JSON arrays and multipart FormData JSON strings.
const actualWeightsSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }

    return value;
  },
  z.array(actualCategoryWeightSchema).min(1).max(30).optional()
);

export const updateCollectionStatusSchema = z
  .object({
    status: z.enum(["SCHEDULED", "COLLECTED"]),

    scheduledPickupDate: z.coerce.date().optional(),

    scheduledPickupTime: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .optional(),

    actualWeights: actualWeightsSchema,

    operatorNotes: z.string().trim().max(2000).optional(),

    recyclingSummary: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, context) => {
    if (data.status === "SCHEDULED") {
      if (!data.scheduledPickupDate) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Confirmed pickup date is required.",
          path: ["scheduledPickupDate"],
        });
      }

      if (!data.scheduledPickupTime) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Confirmed pickup time is required.",
          path: ["scheduledPickupTime"],
        });
      }

      if (data.actualWeights) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Actual weights can only be submitted after collection.",
          path: ["actualWeights"],
        });
      }
    }

    if (data.status === "COLLECTED" && !data.actualWeights?.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Category-wise actual weights are required.",
        path: ["actualWeights"],
      });
    }

    if (data.actualWeights) {
      const ids = data.actualWeights.map((item) => item.categoryId);

      if (new Set(ids).size !== ids.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Duplicate category weights are not allowed.",
          path: ["actualWeights"],
        });
      }
    }
  });

export type UpdateCollectionStatusInput = z.infer<
  typeof updateCollectionStatusSchema
>;
