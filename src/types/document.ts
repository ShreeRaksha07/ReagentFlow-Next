export type DocumentCategory =
  | "Safety Data Sheets (SDS)"
  | "Purchase Invoices"
  | "Chemical Certificates"
  | "Quality Inspection Documents"
  | "Other Supporting Documents";

export type DocumentFileType = "PDF" | "CSV" | "XLSX" | "PNG" | "TXT";

export interface InventoryDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  chemicalId?: string;
  chemicalName?: string;
  batchId?: string;
  batchNumber?: string;
  supplierId?: string;
  supplierName?: string;
  uploadedById: string;
  uploadedByName: string;
  uploadDate: string;
  fileType: DocumentFileType;
  fileSizeLabel: string;
  version?: string;
  summary: string;
  contentPreview: string;
  storageMode?: "demo-preview" | "backend";
  fileUrl?: string;
  objectUrl?: string;
}

export interface DocumentUploadValues {
  name: string;
  category: DocumentCategory;
  chemicalId?: string;
  batchId?: string;
  supplierId?: string;
  version?: string;
  summary: string;
  fileType: DocumentFileType;
  fileSizeLabel: string;
  contentPreview: string;
  storageMode?: "demo-preview" | "backend";
  fileUrl?: string;
  objectUrl?: string;
  file?: File;
}
