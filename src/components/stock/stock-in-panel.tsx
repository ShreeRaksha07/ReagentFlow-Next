"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PackagePlus } from "lucide-react";
import { stockInSchema } from "@/lib/validations/stock";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { getTodayIso } from "@/lib/utils/date";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

type StockInFormValues = z.infer<typeof stockInSchema>;

export function StockInPanel({ defaultChemicalId }: { defaultChemicalId?: string }) {
  const { chemicals, batches, suppliers, settings, permissions, performStockIn } =
    useInventory();
  const { addToast } = useToast();

  const activeChemicals = useMemo(
    () => chemicals.filter((c) => !c.isArchived),
    [chemicals]
  );
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.status === "Active"),
    [suppliers]
  );

  const [pendingValues, setPendingValues] = useState<StockInFormValues | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StockInFormValues>({
    resolver: zodResolver(stockInSchema) as never,
    defaultValues: {
      chemicalId: defaultChemicalId || activeChemicals[0]?.id || "",
      mode: "new_batch",
      batchId: "",
      newBatchNumber: "",
      newBatchManufacturingDate: getTodayIso(),
      newBatchExpiryDate: "",
      newBatchStorageLocation: settings.storageLocations[0] ?? "",
      quantity: 25,
      supplierId: activeSuppliers[0]?.id || "",
      receivedDate: getTodayIso(),
      referenceNumber: "",
      remarks: "",
    },
  });

  const chemicalId = useWatch({ control, name: "chemicalId" });
  const mode = useWatch({ control, name: "mode" });
  const selectedChemical = chemicals.find((c) => c.id === chemicalId);

  const chemicalBatches = useMemo(
    () => batches.filter((b) => b.chemicalId === chemicalId && b.status !== "Expired"),
    [batches, chemicalId]
  );

  useEffect(() => {
    if (defaultChemicalId) {
      setValue("chemicalId", defaultChemicalId);
    }
  }, [defaultChemicalId, setValue]);

  const onValidated = (values: StockInFormValues) => {
    setPendingValues(values);
  };

  const handleConfirm = async () => {
    if (!pendingValues) return;
    try {
      const res = await performStockIn({
        chemicalId: pendingValues.chemicalId,
        mode: pendingValues.mode,
        batchId: pendingValues.batchId,
        newBatch:
          pendingValues.mode === "new_batch"
            ? {
                batchNumber: pendingValues.newBatchNumber!.trim(),
                manufacturingDate: pendingValues.newBatchManufacturingDate!,
                expiryDate: pendingValues.newBatchExpiryDate!,
                storageLocation: pendingValues.newBatchStorageLocation!,
              }
            : undefined,
        quantity: Number(pendingValues.quantity),
        supplierId: pendingValues.supplierId,
        receivedDate: pendingValues.receivedDate,
        referenceNumber: pendingValues.referenceNumber.trim(),
        remarks: pendingValues.remarks?.trim(),
      });

      addToast({
        title: "Stock-In Recorded",
        description: `${res.transaction.transactionCode}: +${pendingValues.quantity} ${selectedChemical?.unit ?? ""} added to batch ${res.batch.batchNumber}.`,
        variant: "success",
      });
      setPendingValues(null);
      reset({
        ...pendingValues,
        newBatchNumber: "",
        referenceNumber: "",
        remarks: "",
      });
    } catch (err) {
      addToast({
        title: "Stock-In Failed",
        description: err instanceof Error ? err.message : "Unable to post stock receipt.",
        variant: "error",
      });
      setPendingValues(null);
    }
  };

  if (!permissions.canPerformStockIn) {
    return (
      <Card>
        <CardContent className="p-6 text-xs text-slate-600">
          Your role ({permissions ? "Viewer" : "Restricted"}) does not have permission to
          record Stock-In receipts.
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PackagePlus className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Stock In — Receive Chemical Inventory
          </CardTitle>
          <CardDescription>
            Top up an existing unexpired batch or register a newly delivered lot directly.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onValidated)} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="si-chem" required>
                  Chemical
                </Label>
                <Select
                  id="si-chem"
                  hasError={Boolean(errors.chemicalId)}
                  {...register("chemicalId")}
                >
                  <option value="">Select chemical...</option>
                  {activeChemicals.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.unit})
                    </option>
                  ))}
                </Select>
                <FieldError message={errors.chemicalId?.message} />
              </div>

              <div>
                <Label htmlFor="si-sup" required>
                  Supplier
                </Label>
                <Select
                  id="si-sup"
                  hasError={Boolean(errors.supplierId)}
                  {...register("supplierId")}
                >
                  <option value="">Select supplier...</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </Select>
                <FieldError message={errors.supplierId?.message} />
              </div>
            </div>

            <fieldset className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
              <legend className="px-1 text-xs font-semibold text-slate-700">
                Batch Assignment Mode
              </legend>
              <div className="flex flex-wrap gap-6 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    value="new_batch"
                    className="accent-[#0f2942]"
                    {...register("mode")}
                  />
                  Register New Batch
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    value="existing_batch"
                    className="accent-[#0f2942]"
                    {...register("mode")}
                  />
                  Add to Existing Batch ({chemicalBatches.length} available)
                </label>
              </div>

              {mode === "existing_batch" ? (
                <div className="mt-3">
                  <Label htmlFor="si-batch" required>
                    Select Existing Batch
                  </Label>
                  <Select
                    id="si-batch"
                    hasError={Boolean(errors.batchId)}
                    {...register("batchId")}
                  >
                    <option value="">Choose batch...</option>
                    {chemicalBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} — Current: {b.availableQuantity} {b.unit} (Exp:{" "}
                        {b.expiryDate})
                      </option>
                    ))}
                  </Select>
                  <FieldError message={errors.batchId?.message} />
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <Label htmlFor="si-new-bat" required>
                      New Batch Number
                    </Label>
                    <Input
                      id="si-new-bat"
                      placeholder="e.g. SHC-2612-C"
                      hasError={Boolean(errors.newBatchNumber)}
                      {...register("newBatchNumber")}
                    />
                    <FieldError message={errors.newBatchNumber?.message} />
                  </div>
                  <div>
                    <Label htmlFor="si-new-mfg" required>
                      Mfg Date
                    </Label>
                    <Input
                      id="si-new-mfg"
                      type="date"
                      hasError={Boolean(errors.newBatchManufacturingDate)}
                      {...register("newBatchManufacturingDate")}
                    />
                    <FieldError message={errors.newBatchManufacturingDate?.message} />
                  </div>
                  <div>
                    <Label htmlFor="si-new-exp" required>
                      Expiry Date
                    </Label>
                    <Input
                      id="si-new-exp"
                      type="date"
                      hasError={Boolean(errors.newBatchExpiryDate)}
                      {...register("newBatchExpiryDate")}
                    />
                    <FieldError message={errors.newBatchExpiryDate?.message} />
                  </div>
                  <div>
                    <Label htmlFor="si-new-loc" required>
                      Storage Location
                    </Label>
                    <Select
                      id="si-new-loc"
                      hasError={Boolean(errors.newBatchStorageLocation)}
                      {...register("newBatchStorageLocation")}
                    >
                      {settings.storageLocations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </Select>
                    <FieldError message={errors.newBatchStorageLocation?.message} />
                  </div>
                </div>
              )}
            </fieldset>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="si-qty" required>
                  Quantity Received ({selectedChemical?.unit ?? "unit"})
                </Label>
                <Input
                  id="si-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  hasError={Boolean(errors.quantity)}
                  {...register("quantity")}
                />
                <FieldError message={errors.quantity?.message} />
              </div>

              <div>
                <Label htmlFor="si-rec-date" required>
                  Received Date
                </Label>
                <Input
                  id="si-rec-date"
                  type="date"
                  hasError={Boolean(errors.receivedDate)}
                  {...register("receivedDate")}
                />
                <FieldError message={errors.receivedDate?.message} />
              </div>

              <div>
                <Label htmlFor="si-ref" required>
                  Invoice / Delivery Reference #
                </Label>
                <Input
                  id="si-ref"
                  placeholder="e.g. INV-BIO-9450"
                  hasError={Boolean(errors.referenceNumber)}
                  {...register("referenceNumber")}
                />
                <FieldError message={errors.referenceNumber?.message} />
              </div>
            </div>

            <div>
              <Label htmlFor="si-remarks">Receiving &amp; QC Check Remarks</Label>
              <Textarea
                id="si-remarks"
                rows={2}
                placeholder="Container seal intact, COA attached, stored per SOP..."
                {...register("remarks")}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="success">
                Review &amp; Submit Stock In
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        onOpenChange={(open) => !open && setPendingValues(null)}
        title="Confirm Stock-In Receipt"
        description="Verify the incoming chemical quantity and invoice reference before committing to the inventory ledger."
        confirmLabel="Confirm Stock In"
        details={
          pendingValues
            ? [
                {
                  label: "Chemical",
                  value: selectedChemical?.name ?? pendingValues.chemicalId,
                },
                {
                  label: "Batch",
                  value:
                    pendingValues.mode === "new_batch"
                      ? `${pendingValues.newBatchNumber} (New)`
                      : batches.find((b) => b.id === pendingValues.batchId)?.batchNumber ??
                        "—",
                },
                {
                  label: "Quantity",
                  value: `+${pendingValues.quantity} ${selectedChemical?.unit ?? ""}`,
                },
                { label: "Reference #", value: pendingValues.referenceNumber },
              ]
            : undefined
        }
        onConfirm={handleConfirm}
      />
    </>
  );
}
