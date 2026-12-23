import { z } from "zod";

export const createOperatorSchema = z.object({
  name: z.string().trim().min(2, "Name must contain at least 2 characters.").max(100),
  email: z.string().trim().email("Please provide a valid email address.").max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8, "Password must contain at least 8 characters.").max(128),
  phoneNumber: z.string().trim().regex(
    /^\+?[0-9\s()-]{10,20}$/,
    "Please provide a valid phone number."
  ),
});

export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
