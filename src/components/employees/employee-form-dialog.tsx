"use client";

import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { employeeSchema } from "@/lib/validations/entities";
import { Employee } from "@/types";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
} from "@/components/ui/form-controls";

type EmployeeFormSchema = z.infer<typeof employeeSchema>;

export function EmployeeFormDialog({
  open,
  onOpenChange,
  editingEmployee,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingEmployee?: Employee | null;
}) {
  const { employees, isMockMode, addEmployee, updateEmployee } = useInventory();
  const { addToast } = useToast();
  const profileReadOnly = !isMockMode && Boolean(editingEmployee);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormSchema>({
    resolver: zodResolver(employeeSchema) as never,
    defaultValues: {
      employeeId: "",
      fullName: "",
      email: "",
      username: "",
      department: "Quality Control (QC)",
      designation: "",
      role: "STAFF",
      status: "Active",
      phone: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingEmployee) {
      reset({
        employeeId: editingEmployee.employeeId,
        fullName: editingEmployee.fullName,
        email: editingEmployee.email,
        username: editingEmployee.username,
        department: editingEmployee.department,
        designation: editingEmployee.designation,
        role: editingEmployee.role,
        status: editingEmployee.status,
        phone: editingEmployee.phone ?? "",
      });
    } else {
      reset({
        employeeId: "",
        fullName: "",
        email: "",
        username: "",
        department: "Quality Control (QC)",
        designation: "",
        role: "STAFF",
        status: "Active",
        phone: "",
      });
    }
  }, [open, editingEmployee, reset]);

  const onSubmit = async (values: EmployeeFormSchema) => {
    const dupId = employees.find(
      (e) =>
        e.employeeId.toLowerCase() === values.employeeId.toLowerCase() &&
        e.id !== editingEmployee?.id
    );
    if (dupId) {
      setError("employeeId", {
        type: "manual",
        message: "Employee ID already exists.",
      });
      return;
    }

    const dupEmail = employees.find(
      (e) =>
        e.email.toLowerCase() === values.email.toLowerCase() &&
        e.id !== editingEmployee?.id
    );
    if (dupEmail) {
      setError("email", {
        type: "manual",
        message: "Corporate email is already assigned.",
      });
      return;
    }

    try {
      if (editingEmployee) {
        await updateEmployee(editingEmployee.id, values);
        addToast({
          title: "Employee Updated",
          description: `${values.fullName} (${values.employeeId}) updated.`,
          variant: "success",
        });
      } else {
        addEmployee(values);
        addToast({
          title: "Employee Provisioned",
          description: `${values.fullName} added. Activation credentials are managed securely by backend auth.`,
          variant: "success",
        });
      }
      onOpenChange(false);
    } catch (err) {
      addToast({
        title: "Update Failed",
        description:
          err instanceof Error ? err.message : "Unable to save employee changes.",
        variant: "error",
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingEmployee ? "Edit Employee Account" : "Provision New Employee"}
      description="Accounts are provisioned strictly by authorized administrators. Passwords are never stored or displayed in the frontend."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="emp-id" required>
              Employee ID
            </Label>
            <Input
              id="emp-id"
              placeholder="e.g. EMP-1052"
              spellCheck={false}
              disabled={profileReadOnly}
              hasError={Boolean(errors.employeeId)}
              {...register("employeeId")}
            />
            <FieldError message={errors.employeeId?.message} />
          </div>

          <div>
            <Label htmlFor="emp-name" required>
              Full Name
            </Label>
            <Input
              id="emp-name"
              placeholder="e.g. Dr. Sameer Joshi"
              disabled={profileReadOnly}
              hasError={Boolean(errors.fullName)}
              {...register("fullName")}
            />
            <FieldError message={errors.fullName?.message} />
          </div>

          <div>
            <Label htmlFor="emp-email" required>
              Corporate Email
            </Label>
            <Input
              id="emp-email"
              type="email"
              spellCheck={false}
              placeholder="name@sakthipoultry.com"
              disabled={profileReadOnly}
              hasError={Boolean(errors.email)}
              {...register("email")}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <div>
            <Label htmlFor="emp-user" required>
              Username
            </Label>
            <Input
              id="emp-user"
              spellCheck={false}
              placeholder="e.g. sameer.qc"
              disabled={profileReadOnly}
              hasError={Boolean(errors.username)}
              {...register("username")}
            />
            <FieldError message={errors.username?.message} />
          </div>

          <div>
            <Label htmlFor="emp-dept" required>
              Department
            </Label>
            <Input
              id="emp-dept"
              placeholder="e.g. Quality Control (QC)"
              disabled={profileReadOnly}
              hasError={Boolean(errors.department)}
              {...register("department")}
            />
            <FieldError message={errors.department?.message} />
          </div>

          <div>
            <Label htmlFor="emp-desig" required>
              Designation
            </Label>
            <Input
              id="emp-desig"
              placeholder="e.g. QC Microbiologist"
              disabled={profileReadOnly}
              hasError={Boolean(errors.designation)}
              {...register("designation")}
            />
            <FieldError message={errors.designation?.message} />
          </div>

          <div>
            <Label htmlFor="emp-role" required>
              Assigned Role
            </Label>
            <Select
              id="emp-role"
              hasError={Boolean(errors.role)}
              {...register("role")}
            >
              <option value="ADMIN">Admin</option>
              <option value="QC_MANAGER">QC Manager</option>
              <option value="STAFF">Staff</option>
              <option value="VIEWER">Viewer</option>
            </Select>
            <FieldError message={errors.role?.message} />
          </div>

          <div>
            <Label htmlFor="emp-status" required>
              Account Status
            </Label>
            <Select
              id="emp-status"
              hasError={Boolean(errors.status)}
              {...register("status")}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
            <FieldError message={errors.status?.message} />
          </div>
        </div>

        <div>
          <Label htmlFor="emp-phone">Phone (Optional)</Label>
          <Input
            id="emp-phone"
            type="tel"
            placeholder="+91 98220 00000"
            {...register("phone")}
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
            {editingEmployee ? "Save Employee" : "Provision Employee"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
