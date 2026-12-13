"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import {
  Field,
  FormError,
  GoogleSignIn,
  PasswordField,
  SubmitButton,
  nextPath,
  useNext,
  useQueryParam,
} from "@/components/auth/fields";
import { api, ApiError } from "@/lib/api";

// Set by the API when Google sign-in sends someone back here.
const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "Google sign-in isn't set up yet. Use your email and password for now.",
  google_cancelled: "Google sign-in was cancelled. Try again, or use your email and password.",
  google_expired: "That Google sign-in took too long or was interrupted. Try again.",
  google_failed: "We couldn't complete the Google sign-in. Try again in a moment.",
  google_unverified:
    "Your Google account's email address isn't verified, so we can't use it to sign you in.",
};

export function LoginForm() {
  const router = useRouter();
  const next = useNext();
  const errorCode = useQueryParam("error") ?? "";
  const googleError = Object.hasOwn(GOOGLE_ERRORS, errorCode) ? GOOGLE_ERRORS[errorCode] : null;
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Already signed in? Skip the form.
    api.me().then(
      () => router.replace(nextPath()),
      () => {},
    );
  }, [router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setSubmitted(true);
    setError(null);
    try {
      await api.login(String(form.get("email")), String(form.get("password")));
      router.replace(next);
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof ApiError && e.status === 401
          ? "That email and password don't match. Check them and try again."
          : e instanceof ApiError && e.status === 422
            ? "Enter your email address and password."
            : "We couldn't reach the server. Try again in a moment.",
      );
    }
  }

  const signupHref = next === "/dashboard" ? "/signup" : `/signup?${new URLSearchParams({ next })}`;

  return (
    <div className="glass w-full rounded-[32px] bg-deep/70 p-7 sm:p-10">
      <h1 className="text-[32px] leading-[1.1] font-light tracking-tight">Log in</h1>
      <p className="mt-2 mb-8 text-white/60">Welcome back to your review inbox.</p>

      <GoogleSignIn next={next} />

      <form onSubmit={onSubmit} className="space-y-5">
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
          placeholder="you@company.com"
        />
        <PasswordField autoComplete="current-password" />
        <FormError>{error ?? (submitted ? null : googleError)}</FormError>
        <SubmitButton busy={busy} label="Log in" busyLabel="Logging in…" />
      </form>

      <p className="mt-8 border-t border-white/8 pt-6 text-[15px] leading-relaxed text-white/55">
        New to auto-bewertung?{" "}
        <Link href={signupHref} className="font-medium text-sky underline-offset-4 hover:underline">
          Create an account
        </Link>
        . Forgot your password? Ask the owner of your organization to reset it.
      </p>
    </div>
  );
}
