"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import {
  Field,
  FormError,
  GoogleSignIn,
  PasswordField,
  SubmitButton,
  nextPath,
  useNext,
} from "@/components/auth/fields";
import { api, ApiError } from "@/lib/api";

const MIN_PASSWORD_LENGTH = 10; // Must match MIN_PASSWORD_LENGTH in backend/app/schemas/auth.py.

export function SignupForm() {
  const router = useRouter();
  const next = useNext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);

  useEffect(() => {
    // Already signed in? Skip the form.
    api.me().then(
      () => router.replace(nextPath()),
      () => {},
    );
  }, [router]);

  const loginHref = next === "/dashboard" ? "/login" : `/login?${new URLSearchParams({ next })}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.signup({
        full_name: String(form.get("full_name")).trim(),
        organization_name: String(form.get("organization_name")).trim(),
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      router.replace(next);
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 409) {
        setError(
          <>
            An account with this email already exists.{" "}
            <Link href={loginHref} className="font-medium underline underline-offset-4">
              Log in instead
            </Link>
            .
          </>,
        );
      } else if (e instanceof ApiError && e.status === 422) {
        setError(
          `Fill in every field, use a valid email address and a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
        );
      } else {
        setError("We couldn't reach the server. Try again in a moment.");
      }
    }
  }

  return (
    <div className="glass w-full rounded-[32px] bg-deep/70 p-7 sm:p-10">
      <h1 className="text-[32px] leading-[1.1] font-light tracking-tight">Create your account</h1>
      <p className="mt-2 mb-8 text-white/60">You&apos;ll be the owner of your new organization.</p>

      <GoogleSignIn next={next} />

      <form onSubmit={onSubmit} className="space-y-5">
        <Field id="full_name" label="Your name" autoComplete="name" required maxLength={200} />
        <Field
          id="organization_name"
          label="Business name"
          autoComplete="organization"
          required
          maxLength={200}
          placeholder="e.g. Bäckerei Schmidt"
        />
        <Field
          id="email"
          label="Work email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@company.com"
        />
        <PasswordField
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        />
        <FormError>{error}</FormError>
        <SubmitButton busy={busy} label="Create account" busyLabel="Creating your account…" />
      </form>

      <p className="mt-8 border-t border-white/8 pt-6 text-[15px] leading-relaxed text-white/55">
        Already have an account?{" "}
        <Link href={loginHref} className="font-medium text-sky underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
