import { z } from "zod";

export const createRecyclingCenterSchema = z.object({
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().min(4).max(400),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email("Invalid email address.").max(254).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
});

export const updateRecyclingCenterSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    address: z.string().trim().min(4).max(400).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z.string().trim().email("Invalid email address.").max(254).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required.",
  });
