"use client";

import React, { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BatchSchema, batchSchema } from "@/lib/validations/batch";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { getTodayIso } from "@/lib/utils/date";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";

interface BatchFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultChemicalId?: string;
}

export function BatchFormDialog({
  open,
  onOpenChange,
  defaultChemicalId,
}: BatchFormDialogProps) {
  const { chemicals, suppliers, batches, settings, registerBatch } = useInventory();
  const { addToast } = useToast();

  const activeChemicals = chemicals.filter((c) => !c.isArchived);
  const activeSuppliers = suppliers.filter((s) => s.status !== "Inactive");

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BatchSchema>({
    resolver: zodResolver(batchSchema) as never,
    defaultValues: {
      chemicalId: defaultChemicalId || activeChemicals[0]?.id || "",
      batchNumber: "",
      supplierId: activeSuppliers[0]?.id || "",
      receivedQuantity: 25,
      unit:
        activeChemicals.find((c) => c.id === defaultChemicalId)?.unit ||
        activeChemicals[0]?.unit ||
        "L",
      manufacturingDate: getTodayIso(),
      receivedDate: getTodayIso(),
      expiryDate: "",
      storageLocation: settings.storageLocations[0] ?? "",
      invoiceReference: "",
      remarks: "",
    },
  });

  const selectedChemId = useWatch({ control, name: "chemicalId" });

  useEffect(() => {
    const chem = chemicals.find((c) => c.id === selectedChemId);
    if (chem) {
      setValue("unit", chem.unit);
    }
  }, [selectedChemId, chemicals, setValue]);

  useEffect(() => {
    if (!open) return;
    const chem =
      activeChemicals.find((c) => c.id === defaultChemicalId) ?? activeChemicals[0];
    reset({
      chemicalId: chem?.id ?? "",
      batchNumber: "",
      supplierId: activeSuppliers[0]?.id ?? "",
      receivedQuantity: 25,
      unit: chem?.unit ?? "L",
      manufacturingDate: getTodayIso(),
      receivedDate: getTodayIso(),
      expiryDate: "",
      storageLocation: settings.storageLocations[0] ?? "",
      invoiceReference: "",
      remarks: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultChemicalId]);

  const onSubmit = async (values: BatchSchema) => {
    const dup = batches.find(
      (b) =>
        b.chemicalId === values.chemicalId &&
        b.batchNumber.toLowerCase() === values.batchNumber.toLowerCase()
    );
    if (dup) {
      setError("batchNumber", {
        type: "manual",
        message: "This batch number already exists for the selected chemical.",
      });
      return;
    }

    try {
      const created = await registerBatch(values);
      addToast({
        title: "Batch Registered",
        description: `Lot ${created.batchNumber} (${created.receivedQuantity} ${created.unit}) added and logged in Stock-In.`,
        variant: "success",
      });
      onOpenChange(false);
    } catch (err) {
      addToast({
        title: "Batch Registration Failed",
        description: err instanceof Error ? err.message : "Unable to register batch.",
        variant: "error",
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Register Chemical Batch"
      description="Log an incoming manufacturer lot with expiry date, supplier provenance, and storage location."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="bat-chem" required>
              Chemical
            </Label>
            <Select
              id="bat-chem"
              hasError={Boolean(errors.chemicalId)}
              {...register("chemicalId")}
            >
              <option value="">Select chemical...</option>
              {activeChemicals.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
            <FieldError message={errors.chemicalId?.message} />
          </div>

          <div>
            <Label htmlFor="bat-num" required>
              Batch / Lot Number
            </Label>
            <Input
              id="bat-num"
              placeholder="e.g. VRS-2612-C"
              spellCheck={false}
              hasError={Boolean(errors.batchNumber)}
              {...register("batchNumber")}
            />
            <FieldError message={errors.batchNumber?.message} />
          </div>

          <div>
            <Label htmlFor="bat-sup" required>
              Supplier
            </Label>
            <Select
              id="bat-sup"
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bat-qty" required>
                Received Quantity
              </Label>
              <Input
                id="bat-qty"
                type="number"
                step="any"
                min="0.01"
                hasError={Boolean(errors.receivedQuantity)}
                {...register("receivedQuantity")}
              />
              <FieldError message={errors.receivedQuantity?.message} />
            </div>
            <div>
              <Label htmlFor="bat-unit" required>
                Unit
              </Label>
              <Input id="bat-unit" readOnly {...register("unit")} />
            </div>
          </div>

          <div>
            <Label htmlFor="bat-mfg" required>
              Manufacturing Date
            </Label>
            <Input
              id="bat-mfg"
              type="date"
              hasError={Boolean(errors.manufacturingDate)}
              {...register("manufacturingDate")}
            />
            <FieldError message={errors.manufacturingDate?.message} />
          </div>

          <div>
            <Label htmlFor="bat-rec" required>
              Received Date
            </Label>
            <Input
              id="bat-rec"
              type="date"
              hasError={Boolean(errors.receivedDate)}
              {...register("receivedDate")}
            />
            <FieldError message={errors.receivedDate?.message} />
          </div>

          <div>
            <Label htmlFor="bat-exp" required>
              Expiry Date
            </Label>
            <Input
              id="bat-exp"
              type="date"
              hasError={Boolean(errors.expiryDate)}
              {...register("expiryDate")}
            />
            <FieldError message={errors.expiryDate?.message} />
          </div>

          <div>
            <Label htmlFor="bat-loc" required>
              Storage Location
            </Label>
            <Select
              id="bat-loc"
              hasError={Boolean(errors.storageLocation)}
              {...register("storageLocation")}
            >
              {settings.storageLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </Select>
            <FieldError message={errors.storageLocation?.message} />
          </div>
        </div>

        <div>
          <Label htmlFor="bat-inv">Invoice / Delivery Reference Attachment</Label>
          <Input
            id="bat-inv"
            placeholder="e.g. INV-BIO-9410 (linked in Documents)"
            {...register("invoiceReference")}
          />
        </div>

        <div>
          <Label htmlFor="bat-remarks">Additional QC / Receiving Remarks</Label>
          <Textarea
            id="bat-remarks"
            rows={2}
            placeholder="Seal integrity check, temperature on arrival, COA status..."
            {...register("remarks")}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Register Batch
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
