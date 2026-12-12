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
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { registerSchema, RegisterFormSchema } from "@/lib/validations/auth";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { ApiError } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";

export default function RegisterPage() {
  const router = useRouter();
  const { currentUser, isHydrated, isMockMode, register: registerAccount } = useInventory();
  const { addToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormSchema>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      department: "",
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    if (isHydrated && currentUser) {
      router.replace("/dashboard");
    }
  }, [isHydrated, currentUser, router]);

  const onSubmit = async (values: RegisterFormSchema) => {
    setAuthError(null);
    try {
      const session = await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        department: values.department,
      });
      addToast({
        title: "Account Created",
        description: `Welcome, ${session.user.fullName}. Your account is active with STAFF access.`,
        variant: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        const firstFieldMsg = Object.values(err.fieldErrors)
          .flat()
          .find((m) => typeof m === "string");
        setAuthError(firstFieldMsg ?? err.message);
      } else {
        setAuthError(
          err instanceof ApiError
            ? err.message
            : "Unable to create account. Please verify your details."
        );
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0f2942] p-7 text-white lg:col-span-5">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
                  <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-lg font-bold tracking-tight">ReagentFlow</h1>
                  <p className="text-xs text-slate-300">
                    Laboratory Chemical Inventory
                  </p>
                </div>
              </div>

              <h2 className="mt-7 text-xl font-semibold leading-snug">
                Employee Self-Registration
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Register your laboratory account using your corporate email address.
                All new accounts are provisioned with standard STAFF access; elevated
                roles are assigned strictly by an Administrator.
              </p>
            </div>

            <div className="mt-8 border-t border-white/10 pt-4 text-[11px] text-slate-300">
              <p className="font-medium text-white">Security Policy</p>
              <p className="mt-0.5">
                Passwords are validated and hashed on the Django backend. Role
                changes and account status are logged in the audit trail.
              </p>
            </div>
          </div>

          <Card className="lg:col-span-7">
            <CardContent className="p-7">
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Create Employee Account
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter your full name, corporate email, and password to register.
                </p>
              </div>

              {isMockMode && (
                <div
                  role="note"
                  className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
                >
                  Registration requires the Django backend (`NEXT_PUBLIC_USE_MOCK_DATA=false`).
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div>
                  <Label htmlFor="reg-name" required>
                    Full Name
                  </Label>
                  <Input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Dr. Ananya Rao"
                    hasError={Boolean(errors.name)}
                    {...register("name")}
                  />
                  <FieldError message={errors.name?.message} />
                </div>

                <div>
                  <Label htmlFor="reg-email" required>
                    Corporate Email
                  </Label>
                  <Input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    placeholder="you@company.com"
                    hasError={Boolean(errors.email)}
                    {...register("email")}
                  />
                  <FieldError message={errors.email?.message} />
                </div>

                <div>
                  <Label htmlFor="reg-dept">Department (Optional)</Label>
                  <Input
                    id="reg-dept"
                    type="text"
                    placeholder="e.g. Quality Control (QC)"
                    hasError={Boolean(errors.department)}
                    {...register("department")}
                  />
                  <FieldError message={errors.department?.message} />
                </div>

                <div>
                  <Label htmlFor="reg-password" required>
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      className="pr-10"
                      hasError={Boolean(errors.password)}
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <FieldError message={errors.password?.message} />
                </div>

                <div>
                  <Label htmlFor="reg-confirm" required>
                    Confirm Password
                  </Label>
                  <Input
                    id="reg-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    hasError={Boolean(errors.confirmPassword)}
                    {...register("confirmPassword")}
                  />
                  <FieldError message={errors.confirmPassword?.message} />
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Creating Account...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Create Account
                    </>
                  )}
                </Button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500">
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-[#0f2942] hover:underline"
                >
                  Sign In
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
