"use client";

import React, { useMemo, useState } from "react";
import { Activity, Edit3, Plus, UserCheck, UserX, Users } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { Employee } from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { RoleBadge } from "@/components/shared/status-badge";
import { EmptyState, PageHeader } from "@/components/shared/states";
import { RoleRestrictedNotice } from "@/components/shared/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmployeeFormDialog } from "@/components/employees/employee-form-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { formatDateTime } from "@/lib/utils/date";
import { useLanguage } from "@/lib/i18n/language-context";

export default function EmployeesPage() {
  const {
    currentUser,
    employees,
    auditLogs,
    settings,
    permissions,
    isMockMode,
    toggleEmployeeStatus,
    updateEmployeeApproval,
  } = useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Employee | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<Employee | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [activityEmployee, setActivityEmployee] = useState<Employee | null>(null);

  const canAccessPage = currentUser?.role === "QC_MANAGER";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (roleFilter !== "ALL" && e.role !== roleFilter) return false;
      if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeId.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    });
  }, [employees, search, roleFilter, statusFilter]);

  const selectedEmployeeLogs = useMemo(() => {
    if (!activityEmployee) return [];
    return auditLogs.filter((l) => l.employeeId === activityEmployee.id);
  }, [auditLogs, activityEmployee]);

  const columns: DataTableColumn<Employee>[] = [
    {
      key: "employeeId",
      header: "Employee ID",
      sortValue: (r) => r.employeeId,
      cell: (r) => (
        <span className="font-mono text-xs font-semibold text-slate-900">
          {r.employeeId}
        </span>
      ),
    },
    {
      key: "fullName",
      header: t("table.employee"),
      sortValue: (r) => r.fullName,
      cell: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.fullName}</p>
          <p className="text-[11px] text-slate-500">{r.email}</p>
        </div>
      ),
    },
    {
      key: "department",
      header: "Department & Designation",
      sortValue: (r) => r.department,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{r.department}</p>
          <p className="text-[11px] text-slate-500">{r.designation}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: t("table.role"),
      sortValue: (r) => r.role,
      cell: (r) => <RoleBadge role={r.role} />,
    },
    {
      key: "status",
      header: t("table.status"),
      sortValue: (r) => r.status,
      cell: (r) => (
        <Badge variant={r.status === "Active" ? "success" : "neutral"}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: "approvalStatus",
      header: t("employees.approval"),
      sortValue: (r) => r.approvalStatus ?? "",
      cell: (r) => (
        <Badge
          variant={
            r.approvalStatus === "APPROVED"
              ? "success"
              : r.approvalStatus === "REJECTED"
                ? "neutral"
                : "warning"
          }
        >
          {r.approvalStatus === "PENDING_APPROVAL"
            ? t("employees.pendingApproval")
            : r.approvalStatus === "APPROVED"
              ? t("employees.approved")
              : r.approvalStatus === "REJECTED"
                ? t("employees.rejected")
                : t("common.status")}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: t("table.actions"),
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="View employee activity"
            onClick={() => setActivityEmployee(r)}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Activity for {r.fullName}</span>
          </Button>
          {permissions.canManageEmployees && (
            <>
              {currentUser?.role === "QC_MANAGER" &&
                r.approvalStatus === "PENDING_APPROVAL" && (
                <Button
                  variant="ghost"
                  size="sm"
                  title={t("employees.reviewApproval")}
                  onClick={() => {
                    setApprovalTarget(r);
                    setRejectionReason("");
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="sr-only">
                    {t("employees.reviewApproval")} {r.fullName}
                  </span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                title="Edit employee & role"
                onClick={() => {
                  setEditing(r);
                  setFormOpen(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Edit {r.fullName}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={r.id === currentUser?.id}
                title={
                  r.id === currentUser?.id
                    ? "Cannot deactivate current session user"
                    : r.status === "Active"
                      ? "Deactivate account"
                      : "Activate account"
                }
                onClick={() => setToggleTarget(r)}
              >
                {r.status === "Active" ? (
                  <UserX className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                )}
                <span className="sr-only">
                  {r.status === "Active" ? "Deactivate" : "Activate"} {r.fullName}
                </span>
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppShell>
      {!canAccessPage ? (
        <RoleRestrictedNotice
          allowedRoles={["QC_MANAGER"]}
          moduleName="Employee Management"
        />
      ) : (
        <div className="space-y-5">
          <PageHeader
            title={t("employees.title")}
            description={t("employees.description")}
            actions={
              permissions.canManageEmployees &&
              isMockMode && (
                <Button
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Employee
                </Button>
              )
            }
          />

          <DataTable
            caption="Provisioned employees directory"
            data={filtered}
            columns={columns}
            getRowId={(r) => r.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name, ID, email, department..."
            pageSize={settings.employeePreferences.tablePageSize}
            filterControls={
              <>
                <Select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-40"
                >
                  <option value="ALL">All Roles</option>
                  <option value="QC_MANAGER">QC Manager</option>
                  <option value="STAFF">Staff</option>
                  <option value="VIEWER">Viewer</option>
                </Select>
                <Select
                  aria-label="Filter by account status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-36"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </Select>
              </>
            }
            emptyState={
              <EmptyState
                icon={<Users className="h-5 w-5" aria-hidden="true" />}
                title="No employees match filters"
                description="Adjust your search or role filters."
              />
            }
          />

          <EmployeeFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            editingEmployee={editing}
          />

          <ConfirmDialog
            open={Boolean(toggleTarget)}
            onOpenChange={(open) => !open && setToggleTarget(null)}
            title={
              toggleTarget?.status === "Active"
                ? "Deactivate Employee Account"
                : "Activate Employee Account"
            }
            description={
              toggleTarget?.status === "Active"
                ? `Deactivating ${toggleTarget.fullName} revokes application access while preserving historical audit entries.`
                : `Reactivating ${toggleTarget?.fullName} restores sign-in access under their assigned role.`
            }
            confirmLabel={
              toggleTarget?.status === "Active" ? "Deactivate Account" : "Activate Account"
            }
            variant={toggleTarget?.status === "Active" ? "destructive" : "default"}
            onConfirm={async () => {
              if (!toggleTarget) return;
              try {
                await toggleEmployeeStatus(toggleTarget.id);
                addToast({
                  title: "Account Status Updated",
                  description: `${toggleTarget.fullName} is now ${
                    toggleTarget.status === "Active" ? "Inactive" : "Active"
                  }.`,
                  variant: "info",
                });
                setToggleTarget(null);
              } catch (err) {
                addToast({
                  title: "Action Failed",
                  description:
                    err instanceof Error
                      ? err.message
                      : "Unable to update employee account status.",
                  variant: "error",
                });
              }
            }}
          />

          <Dialog
            open={Boolean(approvalTarget)}
            onOpenChange={(open) => !open && setApprovalTarget(null)}
            title={`${t("employees.reviewTitle")} — ${approvalTarget?.fullName ?? ""}`}
            description={t("employees.approvalDescription")}
            maxWidthClass="max-w-md"
          >
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                {t("employees.approvalExplanation")}
              </p>
              <div>
                <Label htmlFor="approval-rejection-reason">
                  {t("employees.rejectionReason")}
                </Label>
                <Textarea
                  id="approval-rejection-reason"
                  rows={3}
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  placeholder={t("employees.rejectionPlaceholder")}
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={async () => {
                    if (!approvalTarget) return;
                    try {
                      await updateEmployeeApproval(approvalTarget.id, "APPROVED");
                      addToast({
                        title: t("employees.approvedToast"),
                        description: `${approvalTarget.fullName} ${t("employees.approvedToastDescription")}`,
                        variant: "success",
                      });
                      setApprovalTarget(null);
                    } catch (err) {
                      addToast({
                        title: t("employees.approvalFailed"),
                        description:
                          err instanceof Error ? err.message : "Unable to approve employee.",
                        variant: "error",
                      });
                    }
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("employees.approveAccount")}
                </Button>
                <Button
                  variant="destructive"
                  disabled={!rejectionReason.trim()}
                  onClick={async () => {
                    if (!approvalTarget) return;
                    try {
                      await updateEmployeeApproval(
                        approvalTarget.id,
                        "REJECTED",
                        rejectionReason.trim()
                      );
                      addToast({
                        title: t("employees.rejectedToast"),
                        description: `${approvalTarget.fullName} ${t("employees.rejectedToastDescription")}`,
                        variant: "info",
                      });
                      setApprovalTarget(null);
                    } catch (err) {
                      addToast({
                        title: t("employees.rejectionFailed"),
                        description:
                          err instanceof Error ? err.message : "Unable to reject employee.",
                        variant: "error",
                      });
                    }
                  }}
                >
                  {t("employees.rejectAccount")}
                </Button>
              </div>
            </div>
          </Dialog>

          <Dialog
            open={Boolean(activityEmployee)}
            onOpenChange={(open) => !open && setActivityEmployee(null)}
            title={`Activity History — ${activityEmployee?.fullName ?? ""}`}
            description={`${activityEmployee?.employeeId ?? ""} · ${activityEmployee?.department ?? ""}`}
            maxWidthClass="max-w-xl"
          >
            {selectedEmployeeLogs.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                No recent audit log activity recorded for this employee.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {selectedEmployeeLogs.map((log) => (
                  <li key={log.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {log.action.replace(/_/g, " ")} · {log.module}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-700">{log.affectedRecord}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.previousValue} → {log.updatedValue}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Dialog>
        </div>
      )}
    </AppShell>
  );
}
