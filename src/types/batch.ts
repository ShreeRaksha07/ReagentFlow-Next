export type BatchStatus =
  | "Active"
  | "Expiring Soon"
  | "Expired"
  | "Quarantined"
  | "Depleted";

export type ExpiryTier = "CRITICAL_7D" | "WARNING_30D" | "ADVISORY_90D" | "EXPIRED" | "OK";

export interface Batch {
  id: string;
  batchNumber: string;
  chemicalId: string;
  supplierId: string;
  receivedQuantity: number;
  availableQuantity: number;
  unit: string;
  manufacturingDate: string;
  receivedDate: string;
  expiryDate: string;
  storageLocation: string;
  isQuarantined: boolean;
  quarantineReason?: string;
  invoiceReference?: string;
  invoiceDocumentId?: string;
  remarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchWithDetails extends Batch {
  chemicalName: string;
  chemicalCode: string;
  chemicalCategory: string;
  supplierName: string;
  status: BatchStatus;
  daysUntilExpiry: number;
  expiryTier: ExpiryTier;
  isEligibleForIssue: boolean;
  fefoRank: number | null;
}

export interface BatchFormValues {
  chemicalId: string;
  batchNumber: string;
  supplierId: string;
  receivedQuantity: number;
  unit: string;
  manufacturingDate: string;
  expiryDate: string;
  receivedDate: string;
  storageLocation: string;
  invoiceReference?: string;
  remarks?: string;
}
