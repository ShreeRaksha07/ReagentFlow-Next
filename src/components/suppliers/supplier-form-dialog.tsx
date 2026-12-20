"use client";

import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supplierSchema } from "@/lib/validations/entities";
import { SupplierWithMetrics } from "@/types";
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

type SupplierFormSchema = z.infer<typeof supplierSchema>;

export function SupplierFormDialog({
  open,
  onOpenChange,
  editingSupplier,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingSupplier?: SupplierWithMetrics | null;
}) {
  const { suppliers, addSupplier, updateSupplier } = useInventory();
  const { addToast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormSchema>({
    resolver: zodResolver(supplierSchema) as never,
    defaultValues: {
      name: "",
      code: "",
      contactPerson: "",
      phone: "",
      email: "",
      address: "",
      status: "Active",
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingSupplier) {
      reset({
        name: editingSupplier.name,
        code: editingSupplier.code,
        contactPerson: editingSupplier.contactPerson,
        phone: editingSupplier.phone,
        email: editingSupplier.email,
        address: editingSupplier.address,
        status: editingSupplier.status,
        notes: editingSupplier.notes ?? "",
      });
    } else {
      reset({
        name: "",
        code: "",
        contactPerson: "",
        phone: "",
        email: "",
        address: "",
        status: "Active",
        notes: "",
      });
    }
  }, [open, editingSupplier, reset]);

  const onSubmit = async (values: SupplierFormSchema) => {
    const dup = suppliers.find(
      (s) =>
        s.code.toLowerCase() === values.code.toLowerCase() &&
        s.id !== editingSupplier?.id
    );
    if (dup) {
      setError("code", {
        type: "manual",
        message: `Supplier code "${values.code}" already exists.`,
      });
      return;
    }

    try {
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, values);
        addToast({
          title: "Supplier Updated",
          description: `${values.name} (${values.code}) updated.`,
          variant: "success",
        });
      } else {
        await addSupplier(values);
        addToast({
          title: "Supplier Added",
          description: `${values.name} (${values.code}) added to approved vendor directory.`,
          variant: "success",
        });
      }
      onOpenChange(false);
    } catch (err) {
      addToast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Unable to save supplier.",
        variant: "error",
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingSupplier ? "Edit Supplier Profile" : "Add Approved Supplier"}
      description="Maintain vendor contact details, compliance status, and procurement notes."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="sup-name" required>
              Supplier Name
            </Label>
            <Input
              id="sup-name"
              placeholder="e.g. BioShield AgroChem Ltd."
              hasError={Boolean(errors.name)}
              {...register("name")}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div>
            <Label htmlFor="sup-code" required>
              Supplier Code
            </Label>
            <Input
              id="sup-code"
              placeholder="e.g. SUP-BIO-06"
              spellCheck={false}
              hasError={Boolean(errors.code)}
              {...register("code")}
            />
            <FieldError message={errors.code?.message} />
          </div>

          <div>
            <Label htmlFor="sup-contact" required>
              Contact Person
            </Label>
            <Input
              id="sup-contact"
              placeholder="Primary account representative"
              hasError={Boolean(errors.contactPerson)}
              {...register("contactPerson")}
            />
            <FieldError message={errors.contactPerson?.message} />
          </div>

          <div>
            <Label htmlFor="sup-phone" required>
              Phone Number
            </Label>
            <Input
              id="sup-phone"
              type="tel"
              placeholder="+91 98230 00000"
              hasError={Boolean(errors.phone)}
              {...register("phone")}
            />
            <FieldError message={errors.phone?.message} />
          </div>

          <div>
            <Label htmlFor="sup-email" required>
              Email Address
            </Label>
            <Input
              id="sup-email"
              type="email"
              spellCheck={false}
              placeholder="orders@supplier.com"
              hasError={Boolean(errors.email)}
              {...register("email")}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <div>
            <Label htmlFor="sup-status" required>
              Supplier Status
            </Label>
            <Select
              id="sup-status"
              hasError={Boolean(errors.status)}
              {...register("status")}
            >
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Inactive">Inactive</option>
            </Select>
            <FieldError message={errors.status?.message} />
          </div>
        </div>

        <div>
          <Label htmlFor="sup-addr" required>
            Address
          </Label>
          <Textarea
            id="sup-addr"
            rows={2}
            placeholder="Registered plant/warehouse address..."
            hasError={Boolean(errors.address)}
            {...register("address")}
          />
          <FieldError message={errors.address?.message} />
        </div>

        <div>
          <Label htmlFor="sup-notes">QC &amp; Procurement Notes</Label>
          <Textarea
            id="sup-notes"
            rows={2}
            placeholder="Certifications, cold-chain terms, or hold reasons..."
            {...register("notes")}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {editingSupplier ? "Save Supplier" : "Add Supplier"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
