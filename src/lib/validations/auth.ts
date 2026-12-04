import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your corporate email or username (at least 3 characters)."),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters."),
  rememberMe: z.boolean().optional(),
});

export type LoginFormSchema = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid corporate email address."),
  employeeId: z
    .string()
    .trim()
    .min(3, "Enter your Employee ID (e.g., EMP-1042)."),
});

export type ForgotPasswordFormSchema = z.infer<typeof forgotPasswordSchema>;
