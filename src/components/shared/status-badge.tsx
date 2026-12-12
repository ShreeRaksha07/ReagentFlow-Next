import React from "react";
import { Badge } from "@/components/ui/badge";
import {
  AdjustmentApprovalStatus,
  AlertSeverity,
  BatchStatus,
  ChemicalInventoryStatus,
  SupplierStatus,
  UserRole,
} from "@/types";
import { ROLE_LABELS } from "@/lib/constants/roles";

export function ChemicalStatusBadge({ status }: { status: ChemicalInventoryStatus }) {
  switch (status) {
    case "Healthy":
      return <Badge variant="success">Healthy</Badge>;
    case "Low Stock":
      return <Badge variant="warning">Low Stock</Badge>;
    case "Out of Stock":
      return <Badge variant="danger">Out of Stock</Badge>;
    case "Archived":
      return <Badge variant="neutral">Archived</Badge>;
  }
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  switch (status) {
    case "Active":
      return <Badge variant="success">Active</Badge>;
    case "Expiring Soon":
      return <Badge variant="warning">Expiring Soon</Badge>;
    case "Expired":
      return <Badge variant="danger">Expired</Badge>;
    case "Quarantined":
      return <Badge variant="danger">Quarantined</Badge>;
    case "Depleted":
      return <Badge variant="neutral">Depleted</Badge>;
  }
}

export function AlertSeverityBadge({ severity }: { severity: AlertSeverity }) {
  switch (severity) {
    case "Critical":
      return <Badge variant="danger">Critical</Badge>;
    case "High":
      return <Badge variant="warning">High</Badge>;
    case "Medium":
      return <Badge variant="info">Medium</Badge>;
    case "Info":
      return <Badge variant="neutral">Info</Badge>;
  }
}

export function SupplierStatusBadge({ status }: { status: SupplierStatus }) {
  switch (status) {
    case "Active":
      return <Badge variant="success">Active</Badge>;
    case "On Hold":
      return <Badge variant="warning">On Hold</Badge>;
    case "Inactive":
      return <Badge variant="neutral">Inactive</Badge>;
  }
}

export function ApprovalStatusBadge({ status }: { status: AdjustmentApprovalStatus }) {
  switch (status) {
    case "Approved":
      return <Badge variant="success">Approved</Badge>;
    case "Pending Approval":
      return <Badge variant="warning">Pending Approval</Badge>;
    case "Rejected":
      return <Badge variant="danger">Rejected</Badge>;
  }
}

export function RoleBadge({ role }: { role: UserRole }) {
  switch (role) {
    case "ADMIN":
      return <Badge variant="navy">{ROLE_LABELS[role]}</Badge>;
    case "QC_MANAGER":
      return <Badge variant="info">{ROLE_LABELS[role]}</Badge>;
    case "STAFF":
      return <Badge variant="success">{ROLE_LABELS[role]}</Badge>;
    case "VIEWER":
      return <Badge variant="neutral">{ROLE_LABELS[role]}</Badge>;
  }
}
