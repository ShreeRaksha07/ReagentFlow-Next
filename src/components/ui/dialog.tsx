"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
}

/**
 * Accessible modal dialog built on the native <dialog> element and showModal().
 * Browser natively manages top layer, inert background, Esc dismissal, and focus return.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidthClass = "max-w-lg",
  closeOnBackdropClick = true,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onOpenChange(false);
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  const isOutsideRect = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onPointerDown={(e) => {
        if (!closeOnBackdropClick) return;
        pressedOutsideRef.current = isOutsideRect(e);
      }}
      onPointerUp={(e) => {
        if (!closeOnBackdropClick) return;
        if (pressedOutsideRef.current && isOutsideRect(e)) {
          onOpenChange(false);
        }
        pressedOutsideRef.current = false;
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl",
        maxWidthClass
      )}
    >
      <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div className="pr-4">
          <h1 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h1>
          {description && (
            <p id={descId} className="mt-1 text-xs text-slate-500">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close dialog"
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#0f2942]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[78vh] overflow-y-auto px-5 py-4 thin-scrollbar">
        {open ? children : null}
      </div>
    </dialog>
  );
}
