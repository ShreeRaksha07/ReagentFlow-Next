"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, FlaskConical, ShieldCheck, TriangleAlert } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { Brand } from "@/components/layout/brand";
import { LanguageSelector } from "@/components/layout/language-selector";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  const router = useRouter();
  const { isHydrated, currentUser } = useInventory();
  const { t } = useLanguage();

  useEffect(() => {
    if (!isHydrated) return;
    if (currentUser) router.replace("/dashboard");
  }, [isHydrated, currentUser, router]);

  if (!isHydrated || currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0f2942] border-t-transparent" />
          <p className="text-xs font-medium text-slate-600">{t("common.loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f7faf8]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-emerald-100/70 via-amber-50/40 to-transparent" />
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-5 py-5 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between gap-4">
          <Brand />
          <LanguageSelector compact />
        </header>

        <section className="grid flex-1 items-center gap-10 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:py-16">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              {t("welcome.badge")}
            </div>
            <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-[#0f2942] sm:text-5xl lg:text-6xl">
              {t("welcome.title")}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              {t("welcome.description")}
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {[
                { Icon: ShieldCheck, label: t("welcome.feature1") },
                { Icon: TriangleAlert, label: t("welcome.feature2") },
                { Icon: FlaskConical, label: t("welcome.feature3") },
              ].map(({ Icon, label }) => {
                return (
                  <div
                    key={label}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-xs font-semibold text-slate-700 shadow-sm"
                  >
                    <Icon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
            <div className="rounded-xl bg-[#0f2942] p-5 text-white">
              <Brand inverse />
              <p className="mt-4 text-sm leading-6 text-slate-200">
                {t("welcome.footer")}
              </p>
            </div>

            <div className="mt-6 space-y-3">
              <Link href="/login" className="block">
                <Button size="lg" className="w-full justify-between">
                  <span>{t("common.signIn")}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <p className="px-1 text-xs text-slate-500">{t("welcome.signInDescription")}</p>

              <Link href="/register" className="block pt-2">
                <Button variant="outline" size="lg" className="w-full justify-between">
                  <span>{t("common.signUp")}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <p className="px-1 text-xs text-slate-500">{t("welcome.signUpDescription")}</p>
            </div>
          </div>
        </section>

        <footer className="border-t border-slate-200 py-4 text-center text-[11px] text-slate-500">
          SAKTHI POULTRY · Chemical Inventory Management System
        </footer>
      </div>
    </main>
  );
}
