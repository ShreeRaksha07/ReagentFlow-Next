import { apiRequest } from "./api";

export const reportService = {
  async exportReport(
    reportId: string,
    format: "csv" | "pdf",
    params: Record<string, string>
  ): Promise<Blob> {
    const query = new URLSearchParams({ ...params, format }).toString();
    return apiRequest<Blob>(`/reports/${reportId}/?${query}`, {
      responseType: "blob",
    });
  },
};
