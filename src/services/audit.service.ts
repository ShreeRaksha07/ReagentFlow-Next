import { AuditLogEntry } from "@/types";
import { apiRequest } from "./api";

export const auditService = {
  async list(): Promise<AuditLogEntry[]> {
    return apiRequest<AuditLogEntry[]>("/audit-logs/");
  },
};
