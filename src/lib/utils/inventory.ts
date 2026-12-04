import {
  Batch,
  BatchStatus,
  BatchWithDetails,
  Chemical,
  ChemicalInventoryStatus,
  ChemicalWithMetrics,
  ExpiryThresholds,
  ExpiryTier,
  InventoryAlert,
  StockOutAllocation,
  StockTransaction,
  Supplier,
  SupplierWithMetrics,
  SystemSettings,
} from "@/types";
import { diffDays, getTodayIso } from "./date";

export function deriveExpiryTier(
  daysUntilExpiry: number,
  thresholds: ExpiryThresholds
): ExpiryTier {
  if (daysUntilExpiry < 0) return "EXPIRED";
  if (daysUntilExpiry <= thresholds.criticalDays) return "CRITICAL_7D";
  if (daysUntilExpiry <= thresholds.warningDays) return "WARNING_30D";
  if (daysUntilExpiry <= thresholds.advisoryDays) return "ADVISORY_90D";
  return "OK";
}

export function deriveBatchStatus(
  batch: Batch,
  thresholds: ExpiryThresholds,
  referenceDate: string = getTodayIso()
): { status: BatchStatus; daysUntilExpiry: number; expiryTier: ExpiryTier } {
  const daysUntilExpiry = diffDays(referenceDate, batch.expiryDate);
  const expiryTier = deriveExpiryTier(daysUntilExpiry, thresholds);

  if (batch.availableQuantity <= 0) {
    return { status: "Depleted", daysUntilExpiry, expiryTier };
  }
  if (batch.isQuarantined) {
    return { status: "Quarantined", daysUntilExpiry, expiryTier };
  }
  if (daysUntilExpiry < 0) {
    return { status: "Expired", daysUntilExpiry, expiryTier };
  }
  if (daysUntilExpiry <= thresholds.advisoryDays) {
    return { status: "Expiring Soon", daysUntilExpiry, expiryTier };
  }
  return { status: "Active", daysUntilExpiry, expiryTier };
}

export function enrichBatchesWithDetails(
  batches: Batch[],
  chemicals: Chemical[],
  suppliers: Supplier[],
  thresholds: ExpiryThresholds,
  referenceDate: string = getTodayIso()
): BatchWithDetails[] {
  const chemMap = new Map(chemicals.map((c) => [c.id, c]));
  const supMap = new Map(suppliers.map((s) => [s.id, s]));

  const preliminary = batches.map((batch) => {
    const chem = chemMap.get(batch.chemicalId);
    const sup = supMap.get(batch.supplierId);
    const { status, daysUntilExpiry, expiryTier } = deriveBatchStatus(
      batch,
      thresholds,
      referenceDate
    );
    const isEligibleForIssue =
      (status === "Active" || status === "Expiring Soon") &&
      batch.availableQuantity > 0 &&
      !batch.isQuarantined &&
      !(chem?.isArchived ?? false);

    return {
      ...batch,
      chemicalName: chem?.name ?? "Unknown Chemical",
      chemicalCode: chem?.code ?? "—",
      chemicalCategory: chem?.category ?? "Other",
      supplierName: sup?.name ?? "Unknown Supplier",
      status,
      daysUntilExpiry,
      expiryTier,
      isEligibleForIssue,
      fefoRank: null as number | null,
    };
  });

  // Assign FEFO rank per chemical among eligible batches (earliest expiry first)
  const byChemical = new Map<string, BatchWithDetails[]>();
  for (const item of preliminary) {
    if (!item.isEligibleForIssue) continue;
    const list = byChemical.get(item.chemicalId) ?? [];
    list.push(item);
    byChemical.set(item.chemicalId, list);
  }

  for (const list of byChemical.values()) {
    list.sort(
      (a, b) =>
        a.expiryDate.localeCompare(b.expiryDate) ||
        a.receivedDate.localeCompare(b.receivedDate)
    );
    list.forEach((b, idx) => {
      b.fefoRank = idx + 1;
    });
  }

  return preliminary;
}

export function enrichChemicalsWithMetrics(
  chemicals: Chemical[],
  batchesWithDetails: BatchWithDetails[]
): ChemicalWithMetrics[] {
  const grouped = new Map<string, BatchWithDetails[]>();
  for (const batch of batchesWithDetails) {
    const list = grouped.get(batch.chemicalId) ?? [];
    list.push(batch);
    grouped.set(batch.chemicalId, list);
  }

  return chemicals.map((chem) => {
    const chemBatches = grouped.get(chem.id) ?? [];
    let eligibleStock = 0;
    let quarantinedStock = 0;
    let expiredStock = 0;
    let activeBatchCount = 0;
    let expiringSoonBatchCount = 0;
    let expiredBatchCount = 0;
    let quarantinedBatchCount = 0;

    for (const b of chemBatches) {
      if (b.status === "Active") {
        eligibleStock += b.availableQuantity;
        activeBatchCount += 1;
      } else if (b.status === "Expiring Soon") {
        eligibleStock += b.availableQuantity;
        activeBatchCount += 1;
        expiringSoonBatchCount += 1;
      } else if (b.status === "Quarantined") {
        quarantinedStock += b.availableQuantity;
        quarantinedBatchCount += 1;
      } else if (b.status === "Expired") {
        expiredStock += b.availableQuantity;
        expiredBatchCount += 1;
      }
    }

    let status: ChemicalInventoryStatus = "Healthy";
    if (chem.isArchived) {
      status = "Archived";
    } else if (eligibleStock <= 0) {
      status = "Out of Stock";
    } else if (eligibleStock <= chem.minStockLevel) {
      status = "Low Stock";
    }

    return {
      ...chem,
      eligibleStock: Number(eligibleStock.toFixed(2)),
      quarantinedStock: Number(quarantinedStock.toFixed(2)),
      expiredStock: Number(expiredStock.toFixed(2)),
      activeBatchCount,
      expiringSoonBatchCount,
      expiredBatchCount,
      quarantinedBatchCount,
      status,
    };
  });
}

export function enrichSuppliersWithMetrics(
  suppliers: Supplier[],
  batchesWithDetails: BatchWithDetails[]
): SupplierWithMetrics[] {
  return suppliers.map((sup) => {
    const supBatches = batchesWithDetails.filter((b) => b.supplierId === sup.id);
    const uniqueChemicals = new Set(supBatches.map((b) => b.chemicalId));
    const activeBatchesCount = supBatches.filter(
      (b) => b.status === "Active" || b.status === "Expiring Soon"
    ).length;
    const sortedDates = [...supBatches]
      .map((b) => b.receivedDate)
      .sort((a, b) => b.localeCompare(a));

    return {
      ...sup,
      chemicalsSuppliedCount: uniqueChemicals.size,
      totalBatchesDelivered: supBatches.length,
      activeBatchesCount,
      lastDeliveryDate: sortedDates[0],
    };
  });
}

/**
 * Recommends FEFO allocations across eligible batches (earliest expiry first).
 */
export function computeFefoAllocations(
  eligibleBatches: BatchWithDetails[],
  requiredQuantity: number
): { allocations: StockOutAllocation[]; shortfall: number } {
  const sorted = [...eligibleBatches]
    .filter((b) => b.isEligibleForIssue && b.availableQuantity > 0)
    .sort(
      (a, b) =>
        a.expiryDate.localeCompare(b.expiryDate) ||
        a.receivedDate.localeCompare(b.receivedDate)
    );

  let remaining = requiredQuantity;
  const allocations: StockOutAllocation[] = [];

  for (const batch of sorted) {
    if (remaining <= 0) break;
    const take = Math.min(batch.availableQuantity, remaining);
    if (take > 0) {
      allocations.push({
        batchId: batch.id,
        quantity: Number(take.toFixed(2)),
      });
      remaining = Number((remaining - take).toFixed(2));
    }
  }

  return { allocations, shortfall: Math.max(0, remaining) };
}

/**
 * Derives deduplicated inventory alerts from current chemicals, batches, and pending adjustments,
 * preserving read/acknowledged state from existing alerts by `dedupeKey`.
 */
export function buildDeduplicatedAlerts(
  chemicalsWithMetrics: ChemicalWithMetrics[],
  batchesWithDetails: BatchWithDetails[],
  transactions: StockTransaction[],
  existingAlerts: InventoryAlert[],
  settings: SystemSettings,
  referenceDate: string = getTodayIso()
): InventoryAlert[] {
  const existingByKey = new Map(existingAlerts.map((a) => [a.dedupeKey, a]));
  const alertMap = new Map<string, InventoryAlert>();

  const registerAlert = (draft: Omit<InventoryAlert, "id" | "isRead" | "isAcknowledged">) => {
    if (alertMap.has(draft.dedupeKey)) return; // Prevent duplicate alerts for same unresolved condition
    const prev = existingByKey.get(draft.dedupeKey);
    alertMap.set(draft.dedupeKey, {
      ...draft,
      id: prev?.id ?? `alrt-${draft.dedupeKey}`,
      isRead: prev?.isRead ?? false,
      isAcknowledged: prev?.isAcknowledged ?? false,
      acknowledgedByName: prev?.acknowledgedByName,
      acknowledgedAt: prev?.acknowledgedAt,
    });
  };

  // 1. Expiry alerts (one unresolved alert per batch reflecting its highest-severity active tier)
  if (settings.notifications.inAppExpiryAlerts) {
    for (const batch of batchesWithDetails) {
      if (batch.availableQuantity <= 0 || batch.status === "Depleted") continue;

      if (batch.status === "Expired") {
        registerAlert({
          dedupeKey: `expiry-expired-${batch.id}`,
          category: "EXPIRY",
          type: "EXPIRY_EXPIRED",
          severity: "Critical",
          title: `Expired Batch: ${batch.batchNumber}`,
          message: `${batch.chemicalName} (${batch.availableQuantity} ${batch.unit}) expired ${Math.abs(batch.daysUntilExpiry)} day(s) ago on ${batch.expiryDate}. Blocked from issue.`,
          chemicalId: batch.chemicalId,
          chemicalName: batch.chemicalName,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          actionHref: `/batches/${batch.id}`,
          createdAt: batch.expiryDate,
          requiresApprovalAck: true,
        });
      } else if (batch.expiryTier === "CRITICAL_7D") {
        registerAlert({
          dedupeKey: `expiry-7d-${batch.id}`,
          category: "EXPIRY",
          type: "EXPIRY_7D",
          severity: "Critical",
          title: `Expiring in ${batch.daysUntilExpiry}d: ${batch.batchNumber}`,
          message: `${batch.chemicalName} has ${batch.availableQuantity} ${batch.unit} expiring within ${settings.expiryThresholds.criticalDays} days (${batch.expiryDate}). Prioritize FEFO issue.`,
          chemicalId: batch.chemicalId,
          chemicalName: batch.chemicalName,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          actionHref: `/batches/${batch.id}`,
          createdAt: referenceDate,
          requiresApprovalAck: true,
        });
      } else if (batch.expiryTier === "WARNING_30D") {
        registerAlert({
          dedupeKey: `expiry-30d-${batch.id}`,
          category: "EXPIRY",
          type: "EXPIRY_30D",
          severity: "High",
          title: `Expiring within ${settings.expiryThresholds.warningDays} days: ${batch.batchNumber}`,
          message: `${batch.chemicalName} (${batch.availableQuantity} ${batch.unit}) expires in ${batch.daysUntilExpiry} days on ${batch.expiryDate}.`,
          chemicalId: batch.chemicalId,
          chemicalName: batch.chemicalName,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          actionHref: `/batches/${batch.id}`,
          createdAt: referenceDate,
        });
      } else if (batch.expiryTier === "ADVISORY_90D") {
        registerAlert({
          dedupeKey: `expiry-90d-${batch.id}`,
          category: "EXPIRY",
          type: "EXPIRY_90D",
          severity: "Medium",
          title: `Expiring within ${settings.expiryThresholds.advisoryDays} days: ${batch.batchNumber}`,
          message: `${batch.chemicalName} (${batch.availableQuantity} ${batch.unit}) expires in ${batch.daysUntilExpiry} days on ${batch.expiryDate}.`,
          chemicalId: batch.chemicalId,
          chemicalName: batch.chemicalName,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          actionHref: `/batches/${batch.id}`,
          createdAt: referenceDate,
        });
      }
    }
  }

  // 2. Stock alerts (one per chemical condition)
  if (settings.notifications.inAppLowStockAlerts && settings.lowStock.enableAutoAlerts) {
    for (const chem of chemicalsWithMetrics) {
      if (chem.isArchived) continue;
      if (chem.status === "Out of Stock") {
        registerAlert({
          dedupeKey: `stock-out-${chem.id}`,
          category: "STOCK",
          type: "OUT_OF_STOCK",
          severity: "Critical",
          title: `Out of Stock: ${chem.name}`,
          message: `Eligible stock for ${chem.name} (${chem.code}) is 0 ${chem.unit}. Minimum required level is ${chem.minStockLevel} ${chem.unit}.`,
          chemicalId: chem.id,
          chemicalName: chem.name,
          actionHref: `/chemicals/${chem.id}`,
          createdAt: referenceDate,
          requiresApprovalAck: true,
        });
      } else if (chem.status === "Low Stock") {
        registerAlert({
          dedupeKey: `stock-low-${chem.id}`,
          category: "STOCK",
          type: "LOW_STOCK",
          severity: "High",
          title: `Below Minimum Stock: ${chem.name}`,
          message: `Eligible stock is ${chem.eligibleStock} ${chem.unit} (minimum threshold: ${chem.minStockLevel} ${chem.unit}). Reorder recommended.`,
          chemicalId: chem.id,
          chemicalName: chem.name,
          actionHref: `/chemicals/${chem.id}`,
          createdAt: referenceDate,
        });
      }

      if (chem.quarantinedStock > 0) {
        registerAlert({
          dedupeKey: `stock-quarantine-${chem.id}`,
          category: "STOCK",
          type: "STOCK_DISCREPANCY",
          severity: "Medium",
          title: `Quarantined Stock Hold: ${chem.name}`,
          message: `${chem.quarantinedStock} ${chem.unit} across ${chem.quarantinedBatchCount} batch(es) is currently quarantined pending QC review.`,
          chemicalId: chem.id,
          chemicalName: chem.name,
          actionHref: `/chemicals/${chem.id}`,
          createdAt: referenceDate,
        });
      }
    }
  }

  // 3. Pending stock adjustment approvals & recent operational events
  if (settings.notifications.inAppPendingApprovals) {
    const chemLookup = new Map(chemicalsWithMetrics.map((c) => [c.id, c]));
    const batchLookup = new Map(batchesWithDetails.map((b) => [b.id, b]));

    for (const tx of transactions) {
      if (tx.type === "ADJUSTMENT" && tx.approvalStatus === "Pending Approval") {
        const chem = chemLookup.get(tx.chemicalId);
        const batch = batchLookup.get(tx.batchId);
        registerAlert({
          dedupeKey: `pending-adj-${tx.id}`,
          category: "OPERATIONAL",
          type: "PENDING_ADJUSTMENT",
          severity: "High",
          title: `Pending Adjustment Approval (${tx.transactionCode})`,
          message: `${tx.performedByName} requested a stock adjustment (${tx.quantityDelta >= 0 ? "+" : ""}${tx.quantityDelta} ${tx.unit}) on ${batch?.batchNumber ?? tx.batchId} (${chem?.name ?? "Chemical"}). Reason: ${tx.adjustmentReason ?? "Variance"}.`,
          chemicalId: tx.chemicalId,
          chemicalName: chem?.name,
          batchId: tx.batchId,
          batchNumber: batch?.batchNumber,
          transactionId: tx.id,
          actionHref: `/stock?tab=adjustment`,
          createdAt: tx.transactionDate,
          requiresApprovalAck: true,
        });
      }
    }
  }

  // Preserve informational operational alerts already created (like new batch received)
  for (const prev of existingAlerts) {
    if (
      (prev.type === "NEW_BATCH_RECEIVED" || prev.type === "INVENTORY_CHANGE") &&
      !alertMap.has(prev.dedupeKey)
    ) {
      alertMap.set(prev.dedupeKey, prev);
    }
  }

  const severityWeight: Record<InventoryAlert["severity"], number> = {
    Critical: 0,
    High: 1,
    Medium: 2,
    Info: 3,
  };

  return Array.from(alertMap.values()).sort((a, b) => {
    if (a.isAcknowledged !== b.isAcknowledged) return a.isAcknowledged ? 1 : -1;
    const sw = severityWeight[a.severity] - severityWeight[b.severity];
    if (sw !== 0) return sw;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
) {
  const escape = (val: string | number | undefined | null) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent =
    "\uFEFF" +
    [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
