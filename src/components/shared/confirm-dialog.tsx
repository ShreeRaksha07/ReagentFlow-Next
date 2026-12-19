"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive" | "warning";
  details?: { label: string; value: string }[];
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "default",
  details,
  onConfirm,
  isSubmitting = false,
}: ConfirmDialogProps) {
  const { t } = useLanguage();
  const resolvedConfirmLabel = confirmLabel ?? t("common.confirm");
  const resolvedCancelLabel = cancelLabel ?? t("common.cancel");
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidthClass="max-w-md"
      closeOnBackdropClick={!isSubmitting}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={
              variant === "destructive"
                ? "mt-0.5 rounded-full bg-red-100 p-2 text-red-700"
                : variant === "warning"
                  ? "mt-0.5 rounded-full bg-amber-100 p-2 text-amber-700"
                  : "mt-0.5 rounded-full bg-[#0f2942]/10 p-2 text-[#0f2942]"
            }
          >
            {variant === "default" ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <p className="text-sm leading-relaxed text-slate-600">{description}</p>
        </div>

        {details && details.length > 0 && (
          <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
            {details.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 py-1.5"
              >
                <dt className="font-medium text-slate-500">{item.label}</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            autoFocus={variant === "destructive"}
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            {resolvedCancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant === "destructive" ? "destructive" : "default"}
            disabled={isSubmitting}
            onClick={() => {
              onConfirm();
            }}
          >
            {isSubmitting ? t("common.processing") : resolvedConfirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
