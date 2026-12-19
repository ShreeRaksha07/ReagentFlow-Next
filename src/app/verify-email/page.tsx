"use client";

import React, { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Home, Loader2, Mail } from "lucide-react";
import { ApiError, authService } from "@/services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";
import { useLanguage } from "@/lib/i18n/language-context";
import { Brand } from "@/components/layout/brand";
import { LanguageSelector } from "@/components/layout/language-selector";

type VerificationState = "verifying" | "verified" | "inactive" | "invalid" | "missing";

export default function VerifyEmailPage() {
  const { t } = useLanguage();
  const [verificationState, setVerificationState] =
    useState<VerificationState>("verifying");
  const [verificationMessageKey, setVerificationMessageKey] = useState<
    "auth.verifyMissing" | "auth.verifyApproved" | "auth.verifyInactive" | "auth.verifyInvalid" | null
  >(null);
  const [email, setEmail] = useState("");
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const verificationStarted = useRef(false);

  useEffect(() => {
    if (verificationStarted.current) return;
    verificationStarted.current = true;

    const fragment = window.location.hash;
    const token = new URLSearchParams(fragment.slice(1)).get("token");
    if (fragment) {
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }

    let active = true;
    if (!token) {
      queueMicrotask(() => {
        if (!active) return;
        setVerificationState("missing");
        setVerificationMessageKey("auth.verifyMissing");
      });
      return () => {
        active = false;
      };
    }

    authService
      .verifyEmail(token)
      .then((result) => {
        if (!active) return;
        setVerificationMessageKey(
          result.detail.toLowerCase().includes("awaiting")
            ? "auth.verifyApproved"
            : "auth.verifyInactive"
        );
        setVerificationState(result.accountActive ? "verified" : "inactive");
      })
      .catch(() => {
        if (!active) return;
        setVerificationMessageKey("auth.verifyInvalid");
        setVerificationState("invalid");
      });

    return () => {
      active = false;
    };
  }, []);

  const handleResend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResendMessage(null);
    setResendError(null);
    setIsResending(true);
    try {
      const result = await authService.resendVerification(email);
      setResendMessage(
        result.emailDelivery === "sent"
          ? t("auth.resendSuccess")
          : t("auth.resendFailed")
      );
    } catch (error) {
      setResendError(
        error instanceof ApiError
          ? error.message
          : t("auth.resendFailed")
      );
    } finally {
      setIsResending(false);
    }
  };

  const isVerifying = verificationState === "verifying";
  const isVerified = verificationState === "verified";
  const isInactive = verificationState === "inactive";
  const verificationMessage = verificationMessageKey
    ? t(verificationMessageKey)
    : "";

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("common.back")}
          </Link>
          <LanguageSelector />
        </div>
        <div className="mb-6 flex items-center justify-center">
          <Brand />
        </div>

        <Card>
          <CardContent className="p-6 sm:p-7">
            <h1 className="text-lg font-bold text-slate-900">{t("auth.verifyTitle")}</h1>

            {isVerifying ? (
              <div role="status" className="mt-5 flex items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t("auth.verifyLoading")}
              </div>
            ) : (
              <div
                role={isVerified ? "status" : "alert"}
                className={`mt-5 flex items-start gap-2.5 rounded-md border p-3.5 text-xs ${
                  isVerified
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : isInactive
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-red-200 bg-red-50 text-red-800"
                }`}
              >
                {isVerified ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <p>{verificationMessage}</p>
              </div>
            )}

            {isVerified && (
              <Link href="/login" className="mt-5 block">
                <Button className="w-full">{t("auth.continueSignIn")}</Button>
              </Link>
            )}

            {isInactive && (
              <Link href="/login" className="mt-5 block">
                <Button variant="outline" className="w-full">{t("common.backToSignIn")}</Button>
              </Link>
            )}

            {(verificationState === "invalid" || verificationState === "missing") && (
              <form onSubmit={handleResend} className="mt-5 space-y-3">
                <p className="text-xs leading-relaxed text-slate-500">
                  {t("auth.verifyDescription")}
                </p>
                <div>
                  <Label htmlFor="resend-email" required>
                    Corporate Email
                  </Label>
                  <Input
                    id="resend-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@company.com"
                  />
                </div>
                {resendMessage && (
                  <p role="status" className="rounded-md bg-slate-100 p-3 text-xs text-slate-700">
                    {resendMessage}
                  </p>
                )}
                {resendError && (
                  <p role="alert" className="text-xs text-red-700">{resendError}</p>
                )}
                <Button type="submit" variant="outline" className="w-full" disabled={isResending}>
                  {isResending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t("auth.processing")}
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      {t("auth.resendVerification")}
                    </>
                  )}
                </Button>
              </form>
            )}

            {!isVerified && !isInactive && (
              <div className="mt-5 border-t border-slate-100 pt-4 text-center">
                <Link href="/login" className="text-xs font-medium text-slate-600 hover:text-[#0f2942]">
                  {t("common.backToSignIn")}
                </Link>
              </div>
            )}
            <Link
              href="/"
              className="mt-4 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f2942]"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              {t("common.backToWelcome")}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
