import { z } from "zod";

export const chemicalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Chemical name must be at least 2 characters.")
    .max(120, "Chemical name cannot exceed 120 characters."),
  code: z
    .string()
    .trim()
    .min(2, "Chemical code is required.")
    .max(30, "Code cannot exceed 30 characters.")
    .regex(/^[A-Za-z0-9-_]+$/, "Use letters, numbers, hyphens, or underscores only."),
  category: z.string().trim().min(1, "Select a chemical category."),
  description: z
    .string()
    .trim()
    .min(5, "Provide a concise chemical description.")
    .max(500),
  unit: z.string().trim().min(1, "Select a measurement unit."),
  minStockLevel: z.coerce
    .number()
    .min(0, "Minimum stock threshold cannot be negative."),
  storageRequirements: z
    .string()
    .trim()
    .min(3, "Specify storage temperature/ventilation requirements."),
  safetyInfo: z
    .string()
    .trim()
    .min(3, "Provide hazard / PPE safety information."),
  handlingInstructions: z
    .string()
    .trim()
    .min(3, "Provide handling and spill procedure instructions."),
  sdsReference: z.string().trim().optional(),
  sdsDocumentId: z.string().trim().optional(),
});

export type ChemicalSchema = z.infer<typeof chemicalSchema>;
