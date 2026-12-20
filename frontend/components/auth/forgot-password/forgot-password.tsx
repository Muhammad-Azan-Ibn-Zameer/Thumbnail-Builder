"use client";

import { type FormEvent } from "react";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, LoaderCircle, ArrowLeft, LogIn, CheckCircle2 } from "lucide-react";
import { getRedirectHref } from "@/lib/auth/auth-redirect";
import { useForgotPassword } from "@/hooks/use-auth";
import CooldownTimer from "@/components/ui/cooldown-timer"
import { RateLimitError } from "@/lib/rateLimit";
import { RATE_LIMIT_ACTIONS } from "@/constants";
import {CooldownTimerState} from "@/types/rateLimit"
import { useQueryClient } from "@tanstack/react-query";
export default function ForgotPasswordForm() {
  const query = useQueryClient()
    
  const {mutateAsync: forgotPassword ,isPending: isSubmitting,isError,error,isSuccess} = useForgotPassword();

   //* cooldown timer and rate limiter setup
  const isRateLimited = error instanceof RateLimitError;
  const rateLimitError = isRateLimited ? error : null;
  const [cooldown, setCooldown] = useState<CooldownTimerState>({ isActive: false });

  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [showValidation, setShowValidation] = useState(false);




  function getEmailError(): string {
    if (!email.trim()) return "Email is required";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address";
    return "";
  }

  const emailError = getEmailError();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setShowValidation(true);
    if (emailError) return;

    try {
      await forgotPassword({
        email: email.trim(),
        ...(redirect ? { redirect } : {}),
      });
    } catch (err) {
      if (err instanceof RateLimitError) {
        query.invalidateQueries({queryKey : ['cooldown']})
      }
      console.error("Forgot password failed:", err);
    }
  }

  if (isSuccess) {
    return (
      <div className="auth-card">
        <div className="auth-success">
          <div className="auth-success-icon">
            <CheckCircle2 aria-hidden="true" />
          </div>
          <h2>Check Your Inbox</h2>
          <p>
            If an account exists for <strong style={{ color: "#f7f3ec" }}>{email}</strong>, we&apos;ll send a password reset link. Check your inbox and spam folder.
          </p>
          <div className="auth-info-box" style={{ marginTop: 4, textAlign: "left" }}>
            <LogIn aria-hidden="true" />
            <span>If you usually sign in with Google, choose <strong>Continue with Google</strong> on the sign-in page instead.</span>
          </div>
          <Link href={getRedirectHref("/login", redirect)} className="auth-submit-button" style={{ marginTop: 8, maxWidth: 260, textDecoration: "none" }}>
            <span className="font-mono">Back to Sign In</span>
            <ArrowRight className="button-arrow" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <Link href={getRedirectHref("/login", redirect)} className="auth-back-link">
        <ArrowLeft aria-hidden="true" />
        Back to sign in
      </Link>

      <div className="auth-card-header">
        <p className="eyebrow font-mono">ACCOUNT RECOVERY</p>
        <h1>Forgot Password?</h1>
        <p className="font-mono subtitle">We&apos;ll send you a reset link</p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label className="field-label font-mono" htmlFor="forgot-email">
            Email Address <b>*</b>
          </label>
          <input
            id="forgot-email"
            type="email"
            className={`auth-input font-mono ${showValidation && emailError ? "input-invalid" : ""}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            disabled={isSubmitting}
            autoComplete="email"
          />
          {showValidation && emailError && (
            <p className="auth-field-error" role="alert">{emailError}</p>
          )}
        </div>


        <CooldownTimer
        action={rateLimitError?.action || RATE_LIMIT_ACTIONS.auth.forgotPasswordVerification }
        isRateLimited={isRateLimited}
        retryAfterExpiresAt={rateLimitError?.retryAfterExpiresAt}
        onCooldownChange={setCooldown}
        />

        {isError && !isRateLimited && (
          <p className="auth-field-error" role="alert">
            {error instanceof Error && error.message
              ? error.message
              : "Could not send the reset link. Please try again."}
          </p>
        )}

        <button
          type="submit"
          className="auth-submit-button"
          disabled={isSubmitting || cooldown.isActive}
        >
          <span className="font-mono">
            {isSubmitting ? "Sending link..." : "Send Reset Link"}
          </span>
          {isSubmitting ? (
            <LoaderCircle className="button-loader" aria-hidden="true" />
          ) : (
            <ArrowRight className="button-arrow" aria-hidden="true" />
          )}
        </button>
      </form>

      <p className="auth-footer">
        Remember your password?{" "}
        <Link href={getRedirectHref("/login", redirect)} className="auth-link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
