import { z } from "zod";

export const createDriverSchema = z.object({
  fullName: z.string().min(2, "Full name is required").max(100),
  email: z.email("Invalid email").toLowerCase(),
  phone: z.string().min(10, "Phone number is required").max(15).optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
