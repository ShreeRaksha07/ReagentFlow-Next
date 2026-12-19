"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  UserCheck,
} from "lucide-react";
import { loginSchema, LoginFormSchema } from "@/lib/validations/auth";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/constants/roles";
import { UserRole } from "@/types";
import { ApiError } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";
import { useLanguage } from "@/lib/i18n/language-context";
import { Brand } from "@/components/layout/brand";
import { LanguageSelector } from "@/components/layout/language-selector";

const DEMO_ROLES: { role: UserRole; hint: string }[] = [
  { role: "ADMIN", hint: "arjun.malhotra@sakthipoultry.com" },
  { role: "QC_MANAGER", hint: "ananya.rao@sakthipoultry.com" },
  { role: "STAFF", hint: "rohan.deshpande@sakthipoultry.com" },
  { role: "VIEWER", hint: "neha.kulkarni@sakthipoultry.com" },
];

export default function LoginPage() {
  const router = useRouter();
  const { currentUser, isHydrated, isMockMode, login, loginWithDemoRole } = useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
      rememberMe: true,
    },
  });

  useEffect(() => {
    if (isHydrated && currentUser) {
      router.replace("/dashboard");
    }
  }, [isHydrated, currentUser, router]);

  const onSubmit = async (values: LoginFormSchema) => {
    setAuthError(null);
    try {
      const session = await login({
        identifier: values.identifier,
        password: values.password,
        rememberMe: values.rememberMe,
      });
      addToast({
        title: `Welcome, ${session.user.fullName}`,
        description: `Signed in as ${ROLE_LABELS[session.user.role]}`,
        variant: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : t("auth.loginError");
      setAuthError(message);
    }
  };

  const handleDemoSignIn = async (role: UserRole) => {
    setAuthError(null);
    setDemoLoadingRole(role);
    try {
      const session = await loginWithDemoRole(role);
      addToast({
        title: `Demo Session Started (${ROLE_LABELS[role]})`,
        description: `Signed in as ${session.user.fullName}`,
        variant: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Failed to initialize demo session."
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto mb-5 flex w-full max-w-4xl items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("common.back")}
        </Link>
        <LanguageSelector />
      </div>
      <div className="mx-auto w-full max-w-4xl">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left brand & system summary panel */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0f2942] p-7 text-white lg:col-span-5">
            <div>
              <Brand inverse />

              <h2 className="mt-8 text-xl font-semibold leading-snug">
                {t("welcome.title")}
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                {t("welcome.description")}
              </p>

              <p className="mt-6 border-t border-white/15 pt-5 text-xs leading-relaxed text-slate-300">
                {t("auth.registerPanelDescription")}
              </p>
            </div>

            <p className="mt-8 text-[11px] leading-relaxed text-slate-300">
              {t("welcome.footer")}
            </p>
          </div>

          {/* Right sign-in card */}
          <Card className="lg:col-span-7">
            <CardContent className="p-6 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">
                  {t("auth.loginTitle")}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {t("auth.loginDescription")}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div>
                  <Label htmlFor="identifier" required>
                    {t("auth.identifier")}
                  </Label>
                  <Input
                    id="identifier"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="e.g. ananya.rao@sakthipoultry.com"
                    hasError={Boolean(errors.identifier)}
                    aria-describedby={errors.identifier ? "identifier-error" : undefined}
                    {...register("identifier")}
                  />
                  <FieldError
                    id="identifier-error"
                    message={errors.identifier?.message}
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <Label htmlFor="password" required className="mb-0">
                      {t("auth.password")}
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-[#0f2942] hover:underline"
                    >
                      {t("auth.forgotPassword")}
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      placeholder={t("auth.password")}
                      hasError={Boolean(errors.password)}
                      aria-describedby={errors.password ? "password-error" : undefined}
                      className="pr-10"
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <FieldError
                    id="password-error"
                    message={errors.password?.message}
                  />
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    id="rememberMe"
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 accent-[#0f2942]"
                    {...register("rememberMe")}
                  />
                  <label
                    htmlFor="rememberMe"
                    className="text-xs font-medium text-slate-600 select-none"
                  >
                    {t("auth.rememberMe")}
                  </label>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={isSubmitting || demoLoadingRole !== null}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t("auth.authenticating")}
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      {t("common.signIn")}
                    </>
                  )}
                </Button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500">
                {t("auth.newEmployee")}{" "}
                <Link
                  href="/register"
                  className="font-semibold text-[#0f2942] hover:underline"
                >
                  {t("auth.createAccount")}
                </Link>
              </p>

              {/* Demo role quick-access (mock mode only) */}
              {isMockMode && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700">
                      {t("auth.demoAccess")}
                    </p>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      {t("auth.demoMode")}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DEMO_ROLES.map(({ role, hint }) => (
                      <button
                        key={role}
                        type="button"
                        disabled={isSubmitting || demoLoadingRole !== null}
                        onClick={() => handleDemoSignIn(role)}
                        title={ROLE_DESCRIPTIONS[role]}
                        className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-[#0f2942]/40 hover:bg-slate-100/80 disabled:opacity-60 cursor-pointer"
                      >
                        <span className="mt-0.5 rounded bg-[#0f2942]/10 p-1 text-[#0f2942]">
                          {demoLoadingRole === role ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900">
                            {ROLE_LABELS[role]}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{hint}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
