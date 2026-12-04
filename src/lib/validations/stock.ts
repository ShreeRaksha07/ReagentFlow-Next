import { z } from "zod";

export const stockInSchema = z
  .object({
    chemicalId: z.string().min(1, "Select a chemical."),
    mode: z.enum(["existing_batch", "new_batch"]),
    batchId: z.string().optional(),
    newBatchNumber: z.string().optional(),
    newBatchManufacturingDate: z.string().optional(),
    newBatchExpiryDate: z.string().optional(),
    newBatchStorageLocation: z.string().optional(),
    quantity: z.coerce
      .number()
      .positive("Quantity received must be greater than 0."),
    supplierId: z.string().min(1, "Select a supplier."),
    receivedDate: z.string().min(1, "Received date is required."),
    referenceNumber: z
      .string()
      .trim()
      .min(2, "Enter invoice or delivery reference number."),
    remarks: z.string().trim().max(400).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "existing_batch" && !data.batchId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select an existing batch or switch to Register New Batch.",
        path: ["batchId"],
      });
    }
    if (data.mode === "new_batch") {
      if (!data.newBatchNumber?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a new batch number.",
          path: ["newBatchNumber"],
        });
      }
      if (!data.newBatchManufacturingDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Manufacturing date is required.",
          path: ["newBatchManufacturingDate"],
        });
      }
      if (!data.newBatchExpiryDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Expiry date is required.",
          path: ["newBatchExpiryDate"],
        });
      } else if (
        data.newBatchManufacturingDate &&
        data.newBatchExpiryDate <= data.newBatchManufacturingDate
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Expiry date must be after manufacturing date.",
          path: ["newBatchExpiryDate"],
        });
      }
      if (!data.newBatchStorageLocation) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Select storage location.",
          path: ["newBatchStorageLocation"],
        });
      }
    }
  });

export const stockOutSchema = z.object({
  chemicalId: z.string().min(1, "Select a chemical."),
  requiredQuantity: z.coerce
    .number()
    .positive("Required quantity must be greater than 0."),
  usagePurpose: z
    .string()
    .trim()
    .min(3, "Specify the usage purpose (e.g. Hatchery Fogging, Water Chlorination)."),
  departmentOrLocation: z
    .string()
    .trim()
    .min(2, "Specify department or poultry unit."),
  issuedTo: z
    .string()
    .trim()
    .min(2, "Enter the name of the person receiving the chemical."),
  remarks: z.string().trim().max(400).optional(),
});

export const stockAdjustmentSchema = z.object({
  batchId: z.string().min(1, "Select a batch to adjust."),
  adjustedQuantity: z.coerce
    .number()
    .min(0, "Adjusted stock cannot be negative."),
  reason: z.string().trim().min(2, "Select or specify adjustment reason."),
  remarks: z
    .string()
    .trim()
    .min(5, "Provide supporting remarks for the audit trail.")
    .max(500),
});
