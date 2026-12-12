"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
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

const DEMO_ROLES: { role: UserRole; hint: string }[] = [
  { role: "ADMIN", hint: "arjun.malhotra@avianpure.com" },
  { role: "QC_MANAGER", hint: "ananya.rao@avianpure.com" },
  { role: "STAFF", hint: "rohan.deshpande@avianpure.com" },
  { role: "VIEWER", hint: "neha.kulkarni@avianpure.com" },
];

export default function LoginPage() {
  const router = useRouter();
  const { currentUser, isHydrated, isMockMode, login, loginWithDemoRole } = useInventory();
  const { addToast } = useToast();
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
          : "Unable to authenticate. Please verify your credentials.";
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
      <div className="mx-auto w-full max-w-4xl">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left brand & system summary panel */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0f2942] p-7 text-white lg:col-span-5">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
                  <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-lg font-bold tracking-tight">ReagentFlow</h1>
                  <p className="text-xs text-slate-300">
                    AvianPure Poultry QC Inventory
                  </p>
                </div>
              </div>

              <h2 className="mt-8 text-xl font-semibold leading-snug">
                Centralized Chemical &amp; Reagent Control for Quality Operations
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Track disinfectants, sanitizers, water-treatment agents, and analytical
                lab reagents with FEFO batch enforcement, expiry risk alerts, and
                immutable QC audit trails.
              </p>

              <dl className="mt-6 space-y-2.5 border-t border-white/15 pt-5 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-300">Batch Issuing Rule</dt>
                  <dd className="font-semibold text-emerald-300">FEFO Enforced</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-300">Account Provisioning</dt>
                  <dd className="font-semibold text-white">Admin Controlled</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-300">Backend Target</dt>
                  <dd className="font-semibold text-slate-100">Django REST + PostgreSQL</dd>
                </div>
              </dl>
            </div>

            <p className="mt-8 text-[11px] leading-relaxed text-slate-300">
              Authorized employees only. Public self-registration is disabled; contact
              your QC Administrator to provision or reactivate an account.
            </p>
          </div>

          {/* Right sign-in card */}
          <Card className="lg:col-span-7">
            <CardContent className="p-6 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">
                  Employee Sign In
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter your corporate email, username, or Employee ID to access the
                  inventory platform.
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
                    Email, Username, or Employee ID
                  </Label>
                  <Input
                    id="identifier"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="e.g. ananya.rao@avianpure.com"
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
                      Password
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-[#0f2942] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      placeholder="Enter your password"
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
                    Remember my session on this workstation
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
                      Authenticating...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      Sign In
                    </>
                  )}
                </Button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500">
                New laboratory employee?{" "}
                <Link
                  href="/register"
                  className="font-semibold text-[#0f2942] hover:underline"
                >
                  Create an account
                </Link>
              </p>

              {/* Demo role quick-access (mock mode only) */}
              {isMockMode && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700">
                      Quick Demo Access (Role-Aware UI Preview)
                    </p>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      Demo Mode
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
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
                    Note: Frontend role guards control UI workflows only. Production
                    authentication &amp; permissions are enforced by Django REST Framework.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
