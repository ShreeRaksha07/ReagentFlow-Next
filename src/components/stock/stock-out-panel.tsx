"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, CheckCircle2, PackageMinus, Sparkles } from "lucide-react";
import { stockOutSchema } from "@/lib/validations/stock";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { computeFefoAllocations } from "@/lib/utils/inventory";
import { formatDisplayDate } from "@/lib/utils/date";
import { StockOutAllocation } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { BatchStatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

type StockOutFormValues = z.infer<typeof stockOutSchema>;

export function StockOutPanel({ defaultChemicalId }: { defaultChemicalId?: string }) {
  const { chemicals, batches, settings, permissions, performStockOut } =
    useInventory();
  const { addToast } = useToast();

  const activeChemicals = useMemo(
    () => chemicals.filter((c) => !c.isArchived),
    [chemicals]
  );

  const [allocationOverride, setAllocationOverride] = useState<{
  key: string;
  values: Record<string, number>;
  } | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState<{
    values: StockOutFormValues;
    allocations: StockOutAllocation[];
  } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StockOutFormValues>({
    resolver: zodResolver(stockOutSchema) as never,
    defaultValues: {
      chemicalId: defaultChemicalId || activeChemicals[0]?.id || "",
      requiredQuantity: 10,
      usagePurpose: "",
      departmentOrLocation: "Central Hatchery Unit IV",
      issuedTo: "",
      remarks: "",
    },
  });

  const chemicalId = useWatch({ control, name: "chemicalId" });
  const requiredQuantity = Number(useWatch({ control, name: "requiredQuantity" }) || 0);
  const selectedChemical = chemicals.find((c) => c.id === chemicalId);

  useEffect(() => {
    if (defaultChemicalId) {
      setValue("chemicalId", defaultChemicalId);
    }
  }, [defaultChemicalId, setValue]);

  const eligibleBatches = useMemo(() => {
    return batches
      .filter((b) => b.chemicalId === chemicalId && b.isEligibleForIssue)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [batches, chemicalId]);

  const ineligibleBatches = useMemo(() => {
    return batches.filter(
      (b) =>
        b.chemicalId === chemicalId &&
        !b.isEligibleForIssue &&
        b.availableQuantity > 0
    );
  }, [batches, chemicalId]);

  const fefoSuggestion = useMemo(() => {
    if (requiredQuantity <= 0) return { allocations: [], shortfall: 0 };
    return computeFefoAllocations(eligibleBatches, requiredQuantity);
  }, [eligibleBatches, requiredQuantity]);
   // Derive default FEFO allocations without synchronizing state in an effect
  const allocationKey = JSON.stringify([
    chemicalId,
    requiredQuantity,
    fefoSuggestion.allocations,
  ]);

  const defaultAllocationsMap = useMemo(() => {
    const next: Record<string, number> = {};

    for (const allocation of fefoSuggestion.allocations) {
      next[allocation.batchId] = allocation.quantity;
    }

    return next;
  }, [fefoSuggestion.allocations]);

  const allocationsMap =
    allocationOverride?.key === allocationKey
      ? allocationOverride.values
      : defaultAllocationsMap;
  const applyFefoSuggestion = () => {
  setAllocationOverride(null);
  setAllocationError(null);
  };
  const totalAllocated = useMemo(
    () =>
      Number(
        Object.values(allocationsMap)
          .reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0)
          .toFixed(2)
      ),
    [allocationsMap]
  );

  const onValidated = (values: StockOutFormValues) => {
    setAllocationError(null);
    if (eligibleBatches.length === 0) {
      setAllocationError("No eligible unexpired/unquarantined batches available.");
      return;
    }

    const allocations: StockOutAllocation[] = [];
    for (const batch of eligibleBatches) {
      const qty = Number(allocationsMap[batch.id] || 0);
      if (qty < 0) {
        setAllocationError("Negative batch issue quantities are not permitted.");
        return;
      }
      if (qty > batch.availableQuantity) {
        setAllocationError(
          `Batch ${batch.batchNumber} only has ${batch.availableQuantity} ${batch.unit} available.`
        );
        return;
      }
      if (qty > 0) {
        allocations.push({ batchId: batch.id, quantity: qty });
      }
    }

    if (allocations.length === 0) {
      setAllocationError("Allocate quantity to at least one eligible batch.");
      return;
    }

    if (Math.abs(totalAllocated - Number(values.requiredQuantity)) > 0.001) {
      setAllocationError(
        `Allocated batch total (${totalAllocated} ${selectedChemical?.unit ?? ""}) must match Required Quantity (${values.requiredQuantity} ${selectedChemical?.unit ?? ""}).`
      );
      return;
    }

    setPendingSubmit({ values, allocations });
  };

  const handleConfirm = async () => {
    if (!pendingSubmit) return;
    try {
      const created = await performStockOut({
        chemicalId: pendingSubmit.values.chemicalId,
        requiredQuantity: Number(pendingSubmit.values.requiredQuantity),
        allocations: pendingSubmit.allocations,
        usagePurpose: pendingSubmit.values.usagePurpose.trim(),
        departmentOrLocation: pendingSubmit.values.departmentOrLocation.trim(),
        issuedTo: pendingSubmit.values.issuedTo.trim(),
        remarks: pendingSubmit.values.remarks?.trim(),
      });

      addToast({
        title: "Stock Issued (FEFO)",
        description: `Recorded ${created.length} batch deduction(s) totaling ${pendingSubmit.values.requiredQuantity} ${selectedChemical?.unit ?? ""}.`,
        variant: "success",
      });
      setPendingSubmit(null);
      reset({
        ...pendingSubmit.values,
        usagePurpose: "",
        issuedTo: "",
        remarks: "",
      });
    } catch (err) {
      addToast({
        title: "Stock-Out Blocked",
        description: err instanceof Error ? err.message : "Failed to issue stock.",
        variant: "error",
      });
      setPendingSubmit(null);
    }
  };

  if (!permissions.canPerformStockOut) {
    return (
      <Card>
        <CardContent className="p-6 text-xs text-slate-600">
          Your role does not have permission to issue chemical stock.
        </CardContent>
      </Card>
    );
  }

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PackageMinus className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
            Stock Out — Issue Inventory (FEFO Enforced)
          </CardTitle>
          <CardDescription>
            Automatically recommends earliest-expiring eligible batches. Expired and
            quarantined lots are strictly blocked from issuance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onValidated)} noValidate className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="so-chem" required>
                  Chemical
                </Label>
                <Select
                  id="so-chem"
                  hasError={Boolean(errors.chemicalId)}
                  {...register("chemicalId")}
                >
                  <option value="">Select chemical...</option>
                  {activeChemicals.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} (Eligible: {c.eligibleStock} {c.unit})
                    </option>
                  ))}
                </Select>
                <FieldError message={errors.chemicalId?.message} />
              </div>

              <div>
                <Label htmlFor="so-qty" required>
                  Required Quantity ({selectedChemical?.unit ?? "unit"})
                </Label>
                <Input
                  id="so-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  hasError={Boolean(errors.requiredQuantity)}
                  {...register("requiredQuantity")}
                />
                <FieldError message={errors.requiredQuantity?.message} />
              </div>
            </div>

            {/* Eligible FEFO Batches Table */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-semibold text-slate-900">
                    Eligible Batches (Sorted by Earliest Expiry — FEFO)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Total eligible stock:{" "}
                    <strong>
                      {selectedChemical?.eligibleStock ?? 0}{" "}
                      {selectedChemical?.unit ?? ""}
                    </strong>
                    {" · "}Allocated:{" "}
                    <strong
                      className={
                        Math.abs(totalAllocated - requiredQuantity) < 0.001
                          ? "text-emerald-700"
                          : "text-amber-700"
                      }
                    >
                      {totalAllocated} {selectedChemical?.unit ?? ""}
                    </strong>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={applyFefoSuggestion}
                  disabled={eligibleBatches.length === 0}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#0f2942]" aria-hidden="true" />
                  Apply FEFO Recommendation
                </Button>
              </div>

              {eligibleBatches.length === 0 ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  No eligible batches available for issue. Check Stock-In or inspect
                  quarantined/expired lots.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2">FEFO</th>
                        <th className="px-3 py-2">Batch No.</th>
                        <th className="px-3 py-2">Expiry</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Available</th>
                        <th className="px-3 py-2 text-right">Issue Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {eligibleBatches.map((b) => {
                        const val = allocationsMap[b.id] ?? 0;
                        return (
                          <tr key={b.id}>
                            <td className="px-3 py-2">
                              <Badge variant={b.fefoRank === 1 ? "navy" : "neutral"}>
                                {b.fefoRank === 1
                                  ? "FEFO #1 (Recommended)"
                                  : `FEFO #${b.fefoRank}`}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                              {b.batchNumber}
                            </td>
                            <td className="px-3 py-2">
                              {formatDisplayDate(b.expiryDate, dateFmt)}{" "}
                              <span className="text-[11px] text-slate-500">
                                ({b.daysUntilExpiry}d)
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <BatchStatusBadge status={b.status} />
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              {b.availableQuantity} {b.unit}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                step="any"
                                min={0}
                                max={b.availableQuantity}
                                aria-label={`Issue quantity from batch ${b.batchNumber}`}
                                value={val}
                                onChange={(e) => {
                                  const num = Math.max(
                                    0,
                                    Number(e.target.value || 0)
                                  );
                                  setAllocationOverride((prev) => ({
                                    key: allocationKey,
                                    values: {
                                      ...(prev?.key === allocationKey
                                        ?prev.values
                                        : defaultAllocationsMap),
                                      [b.id]: num,
                                    },
            }));
                                  setAllocationError(null);
                                }}
                                className="h-8 w-24 rounded border border-slate-300 px-2 text-right font-mono text-xs focus:border-[#0f2942] focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {fefoSuggestion.shortfall > 0 && eligibleBatches.length > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Requested quantity exceeds eligible stock by {fefoSuggestion.shortfall}{" "}
                  {selectedChemical?.unit}.
                </p>
              )}

              {ineligibleBatches.length > 0 && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Excluded from selection:{" "}
                  {ineligibleBatches
                    .map(
                      (b) =>
                        `${b.batchNumber} (${b.status}: ${b.availableQuantity} ${b.unit})`
                    )
                    .join(", ")}
                  .
                </p>
              )}

              {allocationError && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-600">
                  {allocationError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="so-purpose" required>
                  Usage Purpose
                </Label>
                <Input
                  id="so-purpose"
                  placeholder="e.g. Hatchery Setter Sanitation"
                  hasError={Boolean(errors.usagePurpose)}
                  {...register("usagePurpose")}
                />
                <FieldError message={errors.usagePurpose?.message} />
              </div>

              <div>
                <Label htmlFor="so-dept" required>
                  Department / Poultry Unit
                </Label>
                <Input
                  id="so-dept"
                  placeholder="e.g. Broiler Farm Block B"
                  hasError={Boolean(errors.departmentOrLocation)}
                  {...register("departmentOrLocation")}
                />
                <FieldError message={errors.departmentOrLocation?.message} />
              </div>

              <div>
                <Label htmlFor="so-issued" required>
                  Issued To (Employee / Tech)
                </Label>
                <Input
                  id="so-issued"
                  placeholder="e.g. Mahesh Pawar"
                  hasError={Boolean(errors.issuedTo)}
                  {...register("issuedTo")}
                />
                <FieldError message={errors.issuedTo?.message} />
              </div>
            </div>

            <div>
              <Label htmlFor="so-remarks">Dispatch Remarks</Label>
              <Textarea
                id="so-remarks"
                rows={2}
                placeholder="PPE checklist verified, container returned empty..."
                {...register("remarks")}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={eligibleBatches.length === 0}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Review &amp; Issue Stock
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingSubmit)}
        onOpenChange={(open) => !open && setPendingSubmit(null)}
        title="Confirm Stock-Out Issuance"
        description="Review the FEFO batch deduction summary below before issuing inventory."
        confirmLabel="Confirm & Issue Stock"
        details={
          pendingSubmit
            ? [
                {
                  label: "Chemical",
                  value: selectedChemical?.name ?? "",
                },
                {
                  label: "Total Issue Qty",
                  value: `${pendingSubmit.values.requiredQuantity} ${selectedChemical?.unit ?? ""}`,
                },
                {
                  label: "Batch Split",
                  value: pendingSubmit.allocations
                    .map((a) => {
                      const b = eligibleBatches.find((eb) => eb.id === a.batchId);
                      return `${b?.batchNumber}: ${a.quantity}`;
                    })
                    .join(" | "),
                },
                {
                  label: "Issued To",
                  value: `${pendingSubmit.values.issuedTo} (${pendingSubmit.values.departmentOrLocation})`,
                },
              ]
            : undefined
        }
        onConfirm={handleConfirm}
      />
    </>
  );
}
