import { z } from "zod";

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Supplier name is required."),
  code: z
    .string()
    .trim()
    .min(2, "Supplier code is required.")
    .regex(/^[A-Za-z0-9-_]+$/, "Use letters, numbers, hyphens, or underscores."),
  contactPerson: z.string().trim().min(2, "Contact person name is required."),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid contact phone number."),
  email: z.string().trim().email("Enter a valid supplier email address."),
  address: z.string().trim().min(5, "Enter complete supplier address."),
  status: z.enum(["Active", "On Hold", "Inactive"]),
  notes: z.string().trim().max(500).optional(),
});

export const employeeSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .min(3, "Employee ID is required (e.g. EMP-1050)."),
  fullName: z.string().trim().min(2, "Full name is required."),
  email: z.string().trim().email("Enter a valid corporate email."),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, dots, underscores, or hyphens."),
  department: z.string().trim().min(2, "Department is required."),
  designation: z.string().trim().min(2, "Designation is required."),
  role: z.enum(["ADMIN", "QC_MANAGER", "STAFF", "VIEWER"]),
  status: z.enum(["Active", "Inactive"]),
  phone: z.string().trim().optional(),
});

export const documentUploadSchema = z.object({
  name: z.string().trim().min(3, "Document title is required."),
  category: z.enum([
    "Safety Data Sheets (SDS)",
    "Purchase Invoices",
    "Chemical Certificates",
    "Quality Inspection Documents",
    "Other Supporting Documents",
  ]),
  chemicalId: z.string().optional(),
  batchId: z.string().optional(),
  supplierId: z.string().optional(),
  version: z.string().trim().optional(),
  summary: z.string().trim().min(5, "Provide a brief document summary."),
});

export const settingsCompanySchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required."),
  facilityName: z.string().trim().min(2, "Facility name is required."),
  facilityCode: z.string().trim().min(2, "Facility code is required."),
  industry: z.string().trim().min(2, "Industry is required."),
  address: z.string().trim().min(5, "Address is required."),
  qcLeadName: z.string().trim().min(2, "QC lead name is required."),
  qcLeadEmail: z.string().trim().email("Enter a valid QC lead email."),
  emergencyPhone: z.string().trim().min(7, "Emergency phone is required."),
});

export const expiryThresholdsSchema = z
  .object({
    advisoryDays: z.coerce.number().int().min(14).max(365),
    warningDays: z.coerce.number().int().min(7).max(180),
    criticalDays: z.coerce.number().int().min(1).max(60),
  })
  .refine((d) => d.criticalDays < d.warningDays && d.warningDays < d.advisoryDays, {
    message: "Thresholds must satisfy: Critical < Warning < Advisory days.",
    path: ["criticalDays"],
  });
