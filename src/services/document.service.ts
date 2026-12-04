import { DocumentUploadValues, InventoryDocument } from "@/types";
import { apiRequest } from "./api";

export const documentService = {
  async list(): Promise<InventoryDocument[]> {
    return apiRequest<InventoryDocument[]>("/documents/");
  },
  async upload(values: DocumentUploadValues): Promise<InventoryDocument> {
    const formData = new FormData();
    formData.append("name", values.name);
    formData.append("category", values.category);
    formData.append("summary", values.summary);
    if (values.chemicalId) formData.append("chemicalId", values.chemicalId);
    if (values.batchId) formData.append("batchId", values.batchId);
    if (values.supplierId) formData.append("supplierId", values.supplierId);
    if (values.version) formData.append("version", values.version);
    if (values.file) formData.append("file", values.file);
    return apiRequest<InventoryDocument>("/documents/", {
      method: "POST",
      body: formData,
    });
  },
  async download(id: string): Promise<Blob> {
    return apiRequest<Blob>(`/documents/${id}/download/`, {
      responseType: "blob",
    });
  },
  async remove(id: string): Promise<void> {
    return apiRequest<void>(`/documents/${id}/`, { method: "DELETE" });
  },
};
