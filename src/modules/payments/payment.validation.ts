import { z } from "zod";

export const checkoutSchema = z.object({
  requestId: z
    .string()
    .trim()
    .min(1, "Collection request ID is required.")
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid collection request ID."),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
