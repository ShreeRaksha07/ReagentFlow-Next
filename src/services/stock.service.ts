import {
  StockAdjustmentPayload,
  StockInPayload,
  StockOutPayload,
  StockTransaction,
} from "@/types";
import { apiRequest } from "./api";

export const stockService = {
  async listTransactions(): Promise<StockTransaction[]> {
    return apiRequest<StockTransaction[]>("/stock/transactions/");
  },
  async submitStockIn(
    payload: StockInPayload
  ): Promise<{ batch: unknown; transaction: StockTransaction }> {
    return apiRequest<{ batch: unknown; transaction: StockTransaction }>("/stock/in/", {
      method: "POST",
      body: payload,
    });
  },
  async submitStockOut(payload: StockOutPayload): Promise<StockTransaction[]> {
    return apiRequest<StockTransaction[]>("/stock/out/", {
      method: "POST",
      body: payload,
    });
  },
  async submitAdjustment(payload: StockAdjustmentPayload): Promise<StockTransaction> {
    return apiRequest<StockTransaction>("/stock/adjustments/", {
      method: "POST",
      body: payload,
    });
  },
  async reviewAdjustment(
    transactionId: string,
    decision: "Approved" | "Rejected",
    note?: string
  ): Promise<StockTransaction> {
    return apiRequest<StockTransaction>(`/stock/adjustments/${transactionId}/review/`, {
      method: "POST",
      body: { decision, note },
    });
  },
};
