export type SupplierStatus = "Active" | "On Hold" | "Inactive";

export interface Supplier {
  id: string;
  name: string;
  code: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  status: SupplierStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierWithMetrics extends Supplier {
  chemicalsSuppliedCount: number;
  totalBatchesDelivered: number;
  activeBatchesCount: number;
  lastDeliveryDate?: string;
}

export interface SupplierFormValues {
  name: string;
  code: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  status: SupplierStatus;
  notes?: string;
}
