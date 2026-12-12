export type AlertCategory = "EXPIRY" | "STOCK" | "OPERATIONAL";

export type AlertSeverity = "Critical" | "High" | "Medium" | "Info";

export type AlertType =
  | "EXPIRY_EXPIRED"
  | "EXPIRY_7D"
  | "EXPIRY_30D"
  | "EXPIRY_90D"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "STOCK_DISCREPANCY"
  | "PENDING_ADJUSTMENT"
  | "NEW_BATCH_RECEIVED"
  | "INVENTORY_CHANGE";

export interface InventoryAlert {
  id: string;
  dedupeKey: string;
  category: AlertCategory;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  chemicalId?: string;
  chemicalName?: string;
  batchId?: string;
  batchNumber?: string;
  transactionId?: string;
  actionHref: string;
  createdAt: string;
  isRead: boolean;
  isAcknowledged: boolean;
  acknowledgedByName?: string;
  acknowledgedAt?: string;
  requiresApprovalAck?: boolean;
}
