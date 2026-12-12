import { Chemical, ChemicalFormValues } from "@/types";
import { apiRequest } from "./api";

export const chemicalService = {
  async list(): Promise<Chemical[]> {
    return apiRequest<Chemical[]>("/chemicals/");
  },
  async getById(id: string): Promise<Chemical> {
    return apiRequest<Chemical>(`/chemicals/${id}/`);
  },
  async create(payload: ChemicalFormValues): Promise<Chemical> {
    return apiRequest<Chemical>("/chemicals/", { method: "POST", body: payload });
  },
  async update(id: string, payload: ChemicalFormValues): Promise<Chemical> {
    return apiRequest<Chemical>(`/chemicals/${id}/`, { method: "PATCH", body: payload });
  },
  async toggleArchive(id: string, isArchived: boolean): Promise<Chemical> {
    return apiRequest<Chemical>(`/chemicals/${id}/`, {
      method: "PATCH",
      body: { isArchived },
    });
  },
};
