"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Scale, ShieldAlert, X } from "lucide-react";
import { stockAdjustmentSchema } from "@/lib/validations/stock";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { StockTransactionWithDetails } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { ApprovalStatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatDisplayDate } from "@/lib/utils/date";

type AdjustmentFormValues = z.infer<typeof stockAdjustmentSchema>;

const ADJUSTMENT_REASONS = [
  "Physical Cycle Count Variance",
  "QC Sample / Standardization Consumption",
  "Spillage / Container Leakage",
  "Damaged / Compromised Packaging",
  "Evaporation / Concentration Loss",
  "Data Entry Correction",
];

export function StockAdjustmentPanel() {
  const {
    batches,
    transactions,
    settings,
    permissions,
    submitStockAdjustment,
    reviewStockAdjustment,
  } = useInventory();
  const { addToast } = useToast();

  const [pendingSubmit, setPendingSubmit] = useState<AdjustmentFormValues | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    tx: StockTransactionWithDetails;
    decision: "Approved" | "Rejected";
  } | null>(null);

  const nonDepletedBatches = useMemo(
    () => batches.filter((b) => b.availableQuantity >= 0),
    [batches]
  );

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(stockAdjustmentSchema) as never,
    defaultValues: {
      batchId: nonDepletedBatches[0]?.id ?? "",
      adjustedQuantity: nonDepletedBatches[0]?.availableQuantity ?? 0,
      reason: ADJUSTMENT_REASONS[0],
      remarks: "",
    },
  });

  const selectedBatchId = useWatch({ control, name: "batchId" });
  const adjustedQty = Number(useWatch({ control, name: "adjustedQuantity" }) ?? 0);
  const selectedBatch = batches.find((b) => b.id === selectedBatchId);

  useEffect(() => {
    if (selectedBatch) {
      setValue("adjustedQuantity", selectedBatch.availableQuantity);
    }
  }, [selectedBatch, setValue]);

  const pendingApprovals = useMemo(
    () =>
      transactions.filter(
        (t) => t.type === "ADJUSTMENT" && t.approvalStatus === "Pending Approval"
      ),
    [transactions]
  );

  const onValidated = (values: AdjustmentFormValues) => {
    setPendingSubmit(values);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingSubmit) return;
    try {
      const tx = await submitStockAdjustment({
        batchId: pendingSubmit.batchId,
        adjustedQuantity: Number(pendingSubmit.adjustedQuantity),
        reason: pendingSubmit.reason,
        remarks: pendingSubmit.remarks.trim(),
      });
      addToast({
        title:
          tx.approvalStatus === "Approved"
            ? "Stock Adjustment Applied"
            : "Adjustment Submitted for Approval",
        description:
          tx.approvalStatus === "Approved"
            ? `${tx.transactionCode}: Batch updated to ${tx.quantityAfter} ${tx.unit}.`
            : `${tx.transactionCode} queued for QC Manager / Admin review.`,
        variant: tx.approvalStatus === "Approved" ? "success" : "info",
      });
      setPendingSubmit(null);
      reset({
        batchId: pendingSubmit.batchId,
        adjustedQuantity: Number(pendingSubmit.adjustedQuantity),
        reason: ADJUSTMENT_REASONS[0],
        remarks: "",
      });
    } catch (err) {
      addToast({
        title: "Adjustment Error",
        description: err instanceof Error ? err.message : "Unable to submit adjustment.",
        variant: "error",
      });
      setPendingSubmit(null);
    }
  };

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <div className="space-y-5">
      {permissions.canSubmitAdjustment ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Stock Adjustment — Physical Variance &amp; Reconciliation
            </CardTitle>
            <CardDescription>
              {permissions.canApproveAdjustment
                ? "As Admin / QC Manager, your adjustments apply immediately and are recorded in the immutable audit ledger."
                : "Staff submissions require QC Manager or Admin approval before modifying batch balances."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onValidated)} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <Label htmlFor="adj-batch" required>
                    Select Batch
                  </Label>
                  <Select
                    id="adj-batch"
                    hasError={Boolean(errors.batchId)}
                    {...register("batchId")}
                  >
                    {nonDepletedBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} — {b.chemicalName} ({b.availableQuantity} {b.unit})
                      </option>
                    ))}
                  </Select>
                  <FieldError message={errors.batchId?.message} />
                </div>

                <div>
                  <Label htmlFor="adj-current">Current System Qty</Label>
                  <Input
                    id="adj-current"
                    readOnly
                    value={
                      selectedBatch
                        ? `${selectedBatch.availableQuantity} ${selectedBatch.unit}`
                        : "—"
                    }
                  />
                </div>

                <div>
                  <Label htmlFor="adj-new" required>
                    Adjusted Qty ({selectedBatch?.unit ?? "unit"})
                  </Label>
                  <Input
                    id="adj-new"
                    type="number"
                    step="any"
                    min={0}
                    hasError={Boolean(errors.adjustedQuantity)}
                    {...register("adjustedQuantity")}
                  />
                  <FieldError message={errors.adjustedQuantity?.message} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="adj-reason" required>
                    Reason for Adjustment
                  </Label>
                  <Select
                    id="adj-reason"
                    hasError={Boolean(errors.reason)}
                    {...register("reason")}
                  >
                    {ADJUSTMENT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                  <FieldError message={errors.reason?.message} />
                </div>

                <div className="flex items-end">
                  <div className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span className="text-slate-500">Net Variance: </span>
                    <strong className="font-mono text-slate-900">
                      {selectedBatch
                        ? `${adjustedQty - selectedBatch.availableQuantity >= 0 ? "+" : ""}${Number(
                            (adjustedQty - selectedBatch.availableQuantity).toFixed(2)
                          )} ${selectedBatch.unit}`
                        : "—"}
                    </strong>
                    <span className="ml-2 text-slate-500">
                      · Status:{" "}
                      <strong>
                        {permissions.canApproveAdjustment
                          ? "Immediate Approval"
                          : "Pending QC Approval"}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <Label htmlFor="adj-remarks" required>
                  Supporting Audit Remarks
                </Label>
                <Textarea
                  id="adj-remarks"
                  rows={2}
                  placeholder="Document dipstick verification, incident report number, or balance discrepancy details..."
                  hasError={Boolean(errors.remarks)}
                  {...register("remarks")}
                />
                <FieldError message={errors.remarks?.message} />
              </div>

              <div className="flex justify-end">
                <Button type="submit">
                  {permissions.canApproveAdjustment
                    ? "Apply Authorized Adjustment"
                    : "Submit for QC Approval"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-6 text-xs text-slate-600">
            Viewer role has read-only access and cannot submit stock adjustments.
          </CardContent>
        </Card>
      )}

      {/* Pending Approvals Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Pending Adjustment Approvals ({pendingApprovals.length})
          </CardTitle>
          <CardDescription>
            Staff-submitted adjustments require QC Manager or Admin authorization before
            batch balances change.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {pendingApprovals.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              No pending stock adjustment requests awaiting approval.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Chemical &amp; Batch</th>
                    <th className="px-4 py-2.5 text-right">Proposed Change</th>
                    <th className="px-4 py-2.5">Reason &amp; Remarks</th>
                    <th className="px-4 py-2.5">Requested By</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingApprovals.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2.5 font-mono">{tx.transactionCode}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{tx.chemicalName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          Batch {tx.batchNumber}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {tx.quantityBefore} →{" "}
                        <strong className="text-[#0f2942]">
                          {tx.quantityAfter} {tx.unit}
                        </strong>{" "}
                        ({tx.quantityDelta >= 0 ? "+" : ""}
                        {tx.quantityDelta})
                      </td>
                      <td className="px-4 py-2.5 max-w-xs">
                        <p className="font-medium text-slate-800">{tx.adjustmentReason}</p>
                        <p className="text-[11px] text-slate-500">{tx.remarks}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p>{tx.performedByName}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDisplayDate(tx.transactionDate, dateFmt)}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <ApprovalStatusBadge status={tx.approvalStatus} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {permissions.canApproveAdjustment ? (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="success"
                              onClick={() =>
                                setReviewTarget({ tx, decision: "Approved" })
                              }
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() =>
                                setReviewTarget({ tx, decision: "Rejected" })
                              }
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            QC Manager / Admin only
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingSubmit)}
        onOpenChange={(open) => !open && setPendingSubmit(null)}
        title="Confirm Stock Adjustment"
        description={
          permissions.canApproveAdjustment
            ? "This adjustment will immediately update the batch balance and create an audit entry."
            : "This request will be queued for QC Manager or Admin authorization."
        }
        confirmLabel={
          permissions.canApproveAdjustment ? "Apply Adjustment" : "Submit Request"
        }
        variant="warning"
        details={
          pendingSubmit && selectedBatch
            ? [
                {
                  label: "Batch",
                  value: `${selectedBatch.batchNumber} (${selectedBatch.chemicalName})`,
                },
                {
                  label: "Current → Adjusted",
                  value: `${selectedBatch.availableQuantity} → ${pendingSubmit.adjustedQuantity} ${selectedBatch.unit}`,
                },
                { label: "Reason", value: pendingSubmit.reason },
              ]
            : undefined
        }
        onConfirm={handleConfirmSubmit}
      />

      <ConfirmDialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => !open && setReviewTarget(null)}
        title={
          reviewTarget?.decision === "Approved"
            ? "Approve Stock Adjustment"
            : "Reject Stock Adjustment"
        }
        description={
          reviewTarget?.decision === "Approved"
            ? "Approving updates the batch available quantity immediately and logs your sign-off."
            : "Rejecting closes the request without altering current batch stock."
        }
        confirmLabel={
          reviewTarget?.decision === "Approved" ? "Approve & Apply" : "Reject Request"
        }
        variant={reviewTarget?.decision === "Rejected" ? "destructive" : "default"}
        details={
          reviewTarget
            ? [
                { label: "Txn Code", value: reviewTarget.tx.transactionCode },
                {
                  label: "Batch",
                  value: `${reviewTarget.tx.batchNumber} (${reviewTarget.tx.chemicalName})`,
                },
                {
                  label: "Proposed Qty",
                  value: `${reviewTarget.tx.quantityAfter} ${reviewTarget.tx.unit}`,
                },
              ]
            : undefined
        }
        onConfirm={async () => {
          if (!reviewTarget) return;
          try {
            await reviewStockAdjustment(reviewTarget.tx.id, reviewTarget.decision);
            addToast({
              title: `Adjustment ${reviewTarget.decision}`,
              description: `${reviewTarget.tx.transactionCode} marked as ${reviewTarget.decision}.`,
              variant: reviewTarget.decision === "Approved" ? "success" : "info",
            });
            setReviewTarget(null);
          } catch (err) {
            addToast({
              title: "Review Failed",
              description: err instanceof Error ? err.message : "Unable to review adjustment.",
              variant: "error",
            });
          }
        }}
      />
    </div>
  );
}
