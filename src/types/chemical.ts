export type ChemicalInventoryStatus =
  | "Healthy"
  | "Low Stock"
  | "Out of Stock"
  | "Archived";

export interface Chemical {
  id: string;
  name: string;
  code: string;
  category: string;
  description: string;
  unit: string;
  minStockLevel: number;
  storageRequirements: string;
  safetyInfo: string;
  handlingInstructions: string;
  sdsDocumentId?: string;
  sdsReference?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChemicalWithMetrics extends Chemical {
  eligibleStock: number;
  quarantinedStock: number;
  expiredStock: number;
  activeBatchCount: number;
  expiringSoonBatchCount: number;
  expiredBatchCount: number;
  quarantinedBatchCount: number;
  status: ChemicalInventoryStatus;
}

export interface ChemicalFormValues {
  name: string;
  code: string;
  category: string;
  description: string;
  unit: string;
  minStockLevel: number;
  storageRequirements: string;
  safetyInfo: string;
  handlingInstructions: string;
  sdsReference?: string;
  sdsDocumentId?: string;
}
