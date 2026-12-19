"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { forgotPasswordSchema, ForgotPasswordFormSchema } from "@/lib/validations/auth";
import { authService } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";
import { Brand } from "@/components/layout/brand";
import { useLanguage } from "@/lib/i18n/language-context";
import { LanguageSelector } from "@/components/layout/language-selector";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormSchema>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ForgotPasswordFormSchema) => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const result = await authService.requestPasswordReset(
        values.email,
        values.newPassword,
        values.confirmPassword
      );
      reset({ email: "", newPassword: "", confirmPassword: "" });
      setSuccessMessage(result.message);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to update the password."
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("common.backToSignIn")}
          </Link>
          <LanguageSelector />
        </div>

        <div className="mb-6 flex justify-center">
          <Brand />
        </div>

        <Card>
          <CardContent className="p-6 sm:p-7">
            <h1 className="text-lg font-bold text-slate-900">{t("forgot.title")}</h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {t("forgot.adminNotice")}
            </p>

            {successMessage ? (
              <div className="mt-5 space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{successMessage}</p>
                </div>
                <Link href="/login" className="block">
                  <Button className="w-full">{t("forgot.returnSignIn")}</Button>
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="mt-5 space-y-4"
              >
                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {errorMessage}
                  </p>
                )}

                <div>
                  <Label htmlFor="reset-email" required>{t("forgot.registeredEmail")}</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@sakthipoultry.com"
                    hasError={Boolean(errors.email)}
                    {...register("email", {
                      onChange: () => {
                        setSuccessMessage(null);
                        setErrorMessage(null);
                      },
                    })}
                  />
                  <FieldError message={errors.email?.message} />
                </div>

                <div>
                  <Label htmlFor="reset-new-password" required>{t("forgot.newPassword")}</Label>
                  <div className="relative">
                    <Input
                      id="reset-new-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      hasError={Boolean(errors.newPassword)}
                      className="pr-10"
                      {...register("newPassword")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400"
                      aria-label={showPassword ? "Hide passwords" : "Show passwords"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <FieldError message={errors.newPassword?.message} />
                </div>

                <div>
                  <Label htmlFor="reset-confirm-password" required>{t("forgot.confirmPassword")}</Label>
                  <Input
                    id="reset-confirm-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    hasError={Boolean(errors.confirmPassword)}
                    {...register("confirmPassword")}
                  />
                  <FieldError message={errors.confirmPassword?.message} />
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t("forgot.updating")}
                    </>
                  ) : (
                    t("forgot.reset")
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
