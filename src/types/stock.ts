export type StockTransactionType = "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT";

export type AdjustmentApprovalStatus = "Approved" | "Pending Approval" | "Rejected";

export interface StockTransaction {
  id: string;
  transactionCode: string;
  type: StockTransactionType;
  chemicalId: string;
  batchId: string;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  unit: string;
  supplierId?: string;
  referenceNumber?: string;
  usagePurpose?: string;
  departmentOrLocation?: string;
  issuedTo?: string;
  adjustmentReason?: string;
  approvalStatus: AdjustmentApprovalStatus;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  performedById: string;
  performedByName: string;
  remarks?: string;
  transactionDate: string;
  createdAt: string;
}

export interface StockTransactionWithDetails extends StockTransaction {
  chemicalName: string;
  chemicalCode: string;
  batchNumber: string;
  supplierName?: string;
}

export interface StockInPayload {
  chemicalId: string;
  mode: "existing_batch" | "new_batch";
  batchId?: string;
  newBatch?: {
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    storageLocation: string;
  };
  quantity: number;
  supplierId: string;
  receivedDate: string;
  referenceNumber: string;
  remarks?: string;
}

export interface StockOutAllocation {
  batchId: string;
  quantity: number;
}

export interface StockOutPayload {
  chemicalId: string;
  requiredQuantity: number;
  allocations: StockOutAllocation[];
  usagePurpose: string;
  departmentOrLocation: string;
  issuedTo: string;
  remarks?: string;
}

export interface StockAdjustmentPayload {
  batchId: string;
  adjustedQuantity: number;
  reason: string;
  remarks: string;
}
