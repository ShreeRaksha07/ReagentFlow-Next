"use client";

import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChemicalSchema, chemicalSchema } from "@/lib/validations/chemical";
import { ChemicalWithMetrics } from "@/types";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";

interface ChemicalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingChemical?: ChemicalWithMetrics | null;
}

export function ChemicalFormDialog({
  open,
  onOpenChange,
  editingChemical,
}: ChemicalFormDialogProps) {
  const { settings, documents, chemicals, addChemical, updateChemical } =
    useInventory();
  const { addToast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChemicalSchema>({
    resolver: zodResolver(chemicalSchema) as never,
    defaultValues: {
      name: "",
      code: "",
      category: settings.chemicalCategories[0] ?? "Disinfectants",
      description: "",
      unit: settings.measurementUnits[0] ?? "L",
      minStockLevel: 20,
      storageRequirements: "",
      safetyInfo: "",
      handlingInstructions: "",
      sdsReference: "",
      sdsDocumentId: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingChemical) {
      reset({
        name: editingChemical.name,
        code: editingChemical.code,
        category: editingChemical.category,
        description: editingChemical.description,
        unit: editingChemical.unit,
        minStockLevel: editingChemical.minStockLevel,
        storageRequirements: editingChemical.storageRequirements,
        safetyInfo: editingChemical.safetyInfo,
        handlingInstructions: editingChemical.handlingInstructions,
        sdsReference: editingChemical.sdsReference ?? "",
        sdsDocumentId: editingChemical.sdsDocumentId ?? "",
      });
    } else {
      reset({
        name: "",
        code: "",
        category: settings.chemicalCategories[0] ?? "Disinfectants",
        description: "",
        unit: settings.measurementUnits[0] ?? "L",
        minStockLevel: 20,
        storageRequirements: "",
        safetyInfo: "",
        handlingInstructions: "",
        sdsReference: "",
        sdsDocumentId: "",
      });
    }
  }, [open, editingChemical, reset, settings.chemicalCategories, settings.measurementUnits]);

  const sdsDocuments = documents.filter(
    (d) => d.category === "Safety Data Sheets (SDS)"
  );

  const onSubmit = async (values: ChemicalSchema) => {
    const duplicateCode = chemicals.find(
      (c) =>
        c.code.toLowerCase() === values.code.toLowerCase() &&
        c.id !== editingChemical?.id
    );
    if (duplicateCode) {
      setError("code", {
        type: "manual",
        message: `Chemical code "${values.code}" is already registered.`,
      });
      return;
    }

    try {
      if (editingChemical) {
        await updateChemical(editingChemical.id, values);
        addToast({
          title: "Chemical Master Updated",
          description: `${values.name} (${values.code}) saved.`,
          variant: "success",
        });
      } else {
        await addChemical(values);
        addToast({
          title: "Chemical Registered",
          description: `${values.name} (${values.code}) added to inventory master.`,
          variant: "success",
        });
      }
      onOpenChange(false);
    } catch (err) {
      addToast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Unable to save chemical.",
        variant: "error",
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingChemical ? "Edit Chemical Master" : "Register New Chemical"}
      description="Maintain standardized chemical metadata, threshold alerts, and QC safety guidelines."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="chem-name" required>
              Chemical Name
            </Label>
            <Input
              id="chem-name"
              placeholder="e.g. Peracetic Acid 15% Sanitizer"
              hasError={Boolean(errors.name)}
              {...register("name")}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div>
            <Label htmlFor="chem-code" required>
              Unique Chemical Code
            </Label>
            <Input
              id="chem-code"
              placeholder="e.g. CHM-SAN-014"
              spellCheck={false}
              hasError={Boolean(errors.code)}
              {...register("code")}
            />
            <FieldError message={errors.code?.message} />
          </div>

          <div>
            <Label htmlFor="chem-category" required>
              Chemical Category
            </Label>
            <Select
              id="chem-category"
              hasError={Boolean(errors.category)}
              {...register("category")}
            >
              {settings.chemicalCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
            <FieldError message={errors.category?.message} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="chem-unit" required>
                Unit
              </Label>
              <Select
                id="chem-unit"
                hasError={Boolean(errors.unit)}
                {...register("unit")}
              >
                {settings.measurementUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
              <FieldError message={errors.unit?.message} />
            </div>

            <div>
              <Label htmlFor="chem-min" required>
                Min Stock Level
              </Label>
              <Input
                id="chem-min"
                type="number"
                step="any"
                min={0}
                hasError={Boolean(errors.minStockLevel)}
                {...register("minStockLevel")}
              />
              <FieldError message={errors.minStockLevel?.message} />
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="chem-desc" required>
            Description &amp; Intended Poultry / QC Application
          </Label>
          <Textarea
            id="chem-desc"
            rows={2}
            placeholder="Describe active composition and approved poultry facility or laboratory usage..."
            hasError={Boolean(errors.description)}
            {...register("description")}
          />
          <FieldError message={errors.description?.message} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="chem-storage" required>
              Storage Requirements
            </Label>
            <Textarea
              id="chem-storage"
              rows={2}
              placeholder="Temperature, ventilation, containment requirements..."
              hasError={Boolean(errors.storageRequirements)}
              {...register("storageRequirements")}
            />
            <FieldError message={errors.storageRequirements?.message} />
          </div>

          <div>
            <Label htmlFor="chem-safety" required>
              Safety Information (PPE &amp; Hazards)
            </Label>
            <Textarea
              id="chem-safety"
              rows={2}
              placeholder="GHS hazard class, required PPE, incompatibilities..."
              hasError={Boolean(errors.safetyInfo)}
              {...register("safetyInfo")}
            />
            <FieldError message={errors.safetyInfo?.message} />
          </div>
        </div>

        <div>
          <Label htmlFor="chem-handling" required>
            Handling &amp; Dilution Instructions
          </Label>
          <Textarea
            id="chem-handling"
            rows={2}
            placeholder="Standard SOP dilution ratio, dispensing hood rules, spill neutralization..."
            hasError={Boolean(errors.handlingInstructions)}
            {...register("handlingInstructions")}
          />
          <FieldError message={errors.handlingInstructions?.message} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="chem-sds-ref">SDS Reference Code</Label>
            <Input
              id="chem-sds-ref"
              placeholder="e.g. SDS-PAA-2026-R3"
              spellCheck={false}
              {...register("sdsReference")}
            />
          </div>

          <div>
            <Label htmlFor="chem-sds-doc">Associated SDS Document</Label>
            <Select id="chem-sds-doc" {...register("sdsDocumentId")}>
              <option value="">None linked</option>
              {sdsDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </Select>
          </div>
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
            {editingChemical ? "Save Changes" : "Register Chemical"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
