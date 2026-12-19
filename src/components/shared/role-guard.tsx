"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { UserRole } from "@/types";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/constants/roles";
import { useLanguage } from "@/lib/i18n/language-context";

export function RoleRestrictedNotice({
  allowedRoles,
  moduleName,
}: {
  allowedRoles: UserRole[];
  moduleName: string;
}) {
  const { currentUser } = useInventory();
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-lg rounded-lg border border-amber-200 bg-amber-50/70 p-6 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold text-slate-900">
        {t("role.accessRestricted")} - {currentUser ? ROLE_LABELS[currentUser.role] : "Current Role"}
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        The <strong>{moduleName}</strong> module is restricted to{" "}
        {allowedRoles.map((r) => ROLE_LABELS[r]).join(" and ")} accounts. Frontend role
        checks enforce UI access; authoritative permissions are enforced by the Django REST
        Framework backend.
      </p>
      <div className="mt-4 flex justify-center">
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            {t("role.returnDashboard")}
          </Button>
        </Link>
      </div>
    </div>
  );
}
