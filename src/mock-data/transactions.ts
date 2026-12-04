import { StockTransaction } from "@/types";

// No verified stock transactions exist yet for the Lab.xlsx laboratory reagents.
// Transactions are recorded at runtime via Stock-In, Stock-Out, and Adjustments.
export const INITIAL_TRANSACTIONS: StockTransaction[] = [];
