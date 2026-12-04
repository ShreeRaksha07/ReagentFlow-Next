import { Supplier, SupplierFormValues } from "@/types";
import { apiRequest } from "./api";

export const supplierService = {
  async list(): Promise<Supplier[]> {
    return apiRequest<Supplier[]>("/suppliers/");
  },
  async getById(id: string): Promise<Supplier> {
    return apiRequest<Supplier>(`/suppliers/${id}/`);
  },
  async create(payload: SupplierFormValues): Promise<Supplier> {
    return apiRequest<Supplier>("/suppliers/", { method: "POST", body: payload });
  },
  async update(id: string, payload: SupplierFormValues): Promise<Supplier> {
    return apiRequest<Supplier>(`/suppliers/${id}/`, { method: "PATCH", body: payload });
  },
};
