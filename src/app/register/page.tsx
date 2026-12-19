"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Mail,
  UserPlus,
} from "lucide-react";
import { registerSchema, RegisterFormSchema } from "@/lib/validations/auth";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { ApiError, authService } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";
import { useLanguage } from "@/lib/i18n/language-context";
import { Brand } from "@/components/layout/brand";
import { LanguageSelector } from "@/components/layout/language-selector";

export default function RegisterPage() {
  const router = useRouter();
  const { currentUser, isHydrated, isMockMode, register: registerAccount } = useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] = useState<{
    detail: string;
    emailDelivery: "sent" | "failed";
  } | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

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
      const result = await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        department: values.department,
      });
      setRegisteredEmail(values.email);
      setRegistrationResult({
        detail: result.detail,
        emailDelivery: result.emailDelivery,
      });
      addToast({
        title: t("auth.accountCreated"),
        description:
          result.emailDelivery === "sent"
            ? t("auth.verificationSent")
            : t("auth.verificationFailed"),
        variant: result.emailDelivery === "sent" ? "success" : "error",
      });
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
            : t("auth.registerError")
        );
      }
    }
  };

  const handleResendVerification = async () => {
    setResendError(null);
    setResendMessage(null);
    setIsResending(true);
    try {
      const result = await authService.resendVerification(registeredEmail);
      setResendMessage(
        result.emailDelivery === "sent"
          ? t("auth.resendSuccess")
          : t("auth.resendFailed")
      );
    } catch (err) {
      setResendError(
        err instanceof ApiError
          ? err.message
          : t("auth.resendFailed")
      );
    } finally {
      setIsResending(false);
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
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0f2942] p-7 text-white lg:col-span-5">
            <div>
              <Brand inverse />

              <h2 className="mt-7 text-xl font-semibold leading-snug">
                {t("auth.registerPanelTitle")}
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {t("auth.registerPanelDescription")}
              </p>
            </div>

            <p className="mt-8 border-t border-white/10 pt-4 text-[11px] text-slate-300">
              {t("welcome.footer")}
            </p>
          </div>

          <Card className="lg:col-span-7">
            <CardContent className="p-7">
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  {t("auth.registerTitle")}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {t("auth.registerFormDescription")}
                </p>
              </div>

              {registrationResult && (
                <div
                  role={registrationResult.emailDelivery === "sent" ? "status" : "alert"}
                  className={`mb-4 rounded-md border px-3.5 py-3 text-xs ${
                    registrationResult.emailDelivery === "sent"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {registrationResult.emailDelivery === "sent" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-semibold">
                        {registrationResult.emailDelivery === "sent"
                          ? t("auth.registrationSuccessful")
                          : t("auth.verificationFailed")}
                      </p>
                      <p className="mt-1">
                        {registrationResult.emailDelivery === "sent"
                          ? t("auth.accountReady")
                          : t("auth.deliveryFailedDescription")}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px]">{t("auth.sentTo")}</p>
                  <p className="font-semibold break-all">{registeredEmail}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={handleResendVerification}
                    disabled={isResending}
                  >
                    {isResending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        {t("auth.processing")}
                      </>
                    ) : (
                      <>
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("auth.resendVerification")}
                      </>
                    )}
                  </Button>
                  {resendMessage && (
                    <p role="status" className="mt-2">{resendMessage}</p>
                  )}
                  {resendError && (
                    <p role="alert" className="mt-2 text-red-700">{resendError}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/login">
                      <Button size="sm">{t("common.signIn")}</Button>
                    </Link>
                    <Link href="/">
                      <Button variant="outline" size="sm">
                        <Home className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("common.backToWelcome")}
                      </Button>
                    </Link>
                  </div>
                </div>
              )}

              {isMockMode && (
                <div
                  role="note"
                  className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
                >
                  {t("auth.mockRegistrationUnavailable")}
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

              {!registrationResult && (
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div>
                  <Label htmlFor="reg-name" required>
                    {t("auth.fullName")}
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
                    {t("auth.email")}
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
                  <Label htmlFor="reg-dept">{t("auth.department")} ({t("common.optional")})</Label>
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
                    {t("auth.password")}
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
                    {t("auth.confirmPassword")}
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
                      {t("auth.creatingAccount")}
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      {t("auth.createAccountButton")}
                    </>
                  )}
                </Button>
              </form>
              )}

              <p className="mt-5 text-center text-xs text-slate-500">
                {t("auth.alreadyHaveAccount")}{" "}
                <Link
                  href="/login"
                  className="font-semibold text-[#0f2942] hover:underline"
                >
                  {t("common.signIn")}
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
