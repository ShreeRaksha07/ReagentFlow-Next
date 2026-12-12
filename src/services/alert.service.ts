import { InventoryAlert } from "@/types";
import { apiRequest } from "./api";

export const alertService = {
  async list(): Promise<InventoryAlert[]> {
    return apiRequest<InventoryAlert[]>("/alerts/");
  },
  async markRead(alertId: string): Promise<InventoryAlert> {
    return apiRequest<InventoryAlert>(`/alerts/${alertId}/read/`, { method: "POST" });
  },
  async markAllRead(): Promise<void> {
    return apiRequest<void>("/alerts/mark-all-read/", { method: "POST" });
  },
  async acknowledge(alertId: string): Promise<InventoryAlert> {
    return apiRequest<InventoryAlert>(`/alerts/${alertId}/acknowledge/`, {
      method: "POST",
    });
  },
};
