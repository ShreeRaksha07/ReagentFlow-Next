import { z } from "zod";

export const batchSchema = z
  .object({
    chemicalId: z.string().trim().min(1, "Select a registered chemical."),
    batchNumber: z
      .string()
      .trim()
      .min(3, "Batch number must be at least 3 characters.")
      .max(40, "Batch number cannot exceed 40 characters."),
    supplierId: z.string().trim().min(1, "Select a supplier."),
    receivedQuantity: z.coerce
      .number()
      .positive("Received quantity must be greater than 0."),
    unit: z.string().trim().min(1, "Unit is required."),
    manufacturingDate: z.string().min(1, "Manufacturing date is required."),
    receivedDate: z.string().min(1, "Received date is required."),
    expiryDate: z.string().min(1, "Expiry date is required."),
    storageLocation: z.string().trim().min(1, "Select a storage location."),
    invoiceReference: z.string().trim().optional(),
    remarks: z.string().trim().max(400).optional(),
  })
  .refine((data) => data.expiryDate > data.manufacturingDate, {
    message: "Expiry date must be later than manufacturing date.",
    path: ["expiryDate"],
  })
  .refine((data) => data.receivedDate >= data.manufacturingDate, {
    message: "Received date cannot precede manufacturing date.",
    path: ["receivedDate"],
  });

export type BatchSchema = z.infer<typeof batchSchema>;
