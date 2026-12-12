"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useInventory } from "@/lib/store/inventory-context";

export default function HomePage() {
  const router = useRouter();
  const { isHydrated, currentUser } = useInventory();

  useEffect(() => {
    if (!isHydrated) return;
    router.replace(currentUser ? "/dashboard" : "/login");
  }, [isHydrated, currentUser, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0f2942] border-t-transparent" />
        <p className="text-xs font-medium text-slate-600">
          Initializing ReagentFlow QC...
        </p>
      </div>
    </div>
  );
}
