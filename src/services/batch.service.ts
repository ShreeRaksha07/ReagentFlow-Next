import { Batch, BatchFormValues } from "@/types";
import { apiRequest } from "./api";

export const batchService = {
  async list(): Promise<Batch[]> {
    return apiRequest<Batch[]>("/batches/");
  },
  async getById(id: string): Promise<Batch> {
    return apiRequest<Batch>(`/batches/${id}/`);
  },
  async create(payload: BatchFormValues): Promise<Batch> {
    return apiRequest<Batch>("/batches/", { method: "POST", body: payload });
  },
  async toggleQuarantine(
    id: string,
    isQuarantined: boolean,
    quarantineReason?: string
  ): Promise<Batch> {
    return apiRequest<Batch>(`/batches/${id}/quarantine/`, {
      method: "POST",
      body: { isQuarantined, quarantineReason },
    });
  },
};
