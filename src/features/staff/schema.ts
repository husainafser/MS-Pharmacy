import { z } from "zod";

/** NIST 800-63B style: length over complexity, block the most common choices. */
const commonPasswords = new Set(["password1234", "admin@123456", "sales@123456", "123456789012", "qwertyuiop12", "passwordpassword", "letmein12345", "welcome12345"]);

export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128, "Use at most 128 characters.")
  .refine((value) => !commonPasswords.has(value.toLowerCase()), "This password is too common. Choose another.")
  .refine((value) => new Set(value).size >= 5, "Use a less repetitive password.");
