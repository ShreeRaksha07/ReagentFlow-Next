import { SystemSettings } from "@/types";
import { apiRequest } from "./api";

export const settingsService = {
  async get(): Promise<SystemSettings> {
    return apiRequest<SystemSettings>("/settings/");
  },
  async update(payload: SystemSettings): Promise<SystemSettings> {
    return apiRequest<SystemSettings>("/settings/", { method: "PUT", body: payload });
  },
};
