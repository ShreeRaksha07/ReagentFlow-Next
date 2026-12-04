"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Loader2, Mail, ShieldCheck } from "lucide-react";
import { forgotPasswordSchema, ForgotPasswordFormSchema } from "@/lib/validations/auth";
import { authService } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-controls";

export default function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormSchema>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "", employeeId: "" },
  });

  const onSubmit = async (values: ForgotPasswordFormSchema) => {
    setErrorMsg(null);
    try {
      const res = await authService.requestPasswordReset(
        values.email,
        values.employeeId
      );
      setSubmittedMessage(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to process password reset request."
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f2942] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-bold text-[#0f2942]">ReagentFlow</p>
            <p className="text-[11px] text-slate-500">AvianPure Poultry QC</p>
          </div>
        </div>

        <Card>
          <CardContent className="p-6 sm:p-7">
            <h1 className="text-lg font-bold text-slate-900">
              Reset Employee Password
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Verify your corporate email and Employee ID. Password resets are logged and
              dispatched through the QC administration workflow.
            </p>

            {submittedMessage ? (
              <div className="mt-5 space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <p className="leading-relaxed">{submittedMessage}</p>
                </div>
                <Link href="/login" className="block">
                  <Button variant="default" className="w-full">
                    Return to Employee Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="mt-5 space-y-4"
              >
                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {errorMsg}
                  </p>
                )}

                <div>
                  <Label htmlFor="reset-email" required>
                    Corporate Email
                  </Label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    placeholder="name@avianpure.com"
                    hasError={Boolean(errors.email)}
                    {...register("email")}
                  />
                  <FieldError message={errors.email?.message} />
                </div>

                <div>
                  <Label htmlFor="reset-emp-id" required>
                    Employee ID
                  </Label>
                  <Input
                    id="reset-emp-id"
                    type="text"
                    spellCheck={false}
                    placeholder="e.g. EMP-1014"
                    hasError={Boolean(errors.employeeId)}
                    {...register("employeeId")}
                  />
                  <FieldError message={errors.employeeId?.message} />
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Submitting Request...
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Request Password Reset
                    </>
                  )}
                </Button>
              </form>
            )}

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f2942]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Sign In
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
