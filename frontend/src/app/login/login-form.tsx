"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Icon } from "@/components/home/icons";
import { api, ApiError } from "@/lib/api";

/** Only same-site paths, so `?next=` can't send people to another website. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/dashboard";
}

const INPUT =
  "h-13 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white shadow-[inset_0_2px_8px_rgba(0,0,0,0.25)] transition outline-none placeholder:text-white/35 focus:border-sky/60 focus:ring-4 focus:ring-sky/15";

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already signed in? Skip the form.
  useEffect(() => {
    api.me().then(
      () => router.replace(nextPath()),
      () => {},
    );
  }, [router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.login(String(form.get("email")), String(form.get("password")));
      router.replace(nextPath());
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

  return (
    <div className="glass w-full rounded-[32px] bg-deep/70 p-7 sm:p-10">
      <h1 className="text-[32px] leading-[1.1] font-light tracking-tight">Log in</h1>
      <p className="mt-2 text-white/60">Use the email address your organization added you with.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <label htmlFor="email" className="block text-[15px] font-medium text-white/85">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            placeholder="you@company.com"
            className={INPUT}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="block text-[15px] font-medium text-white/85">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className={`${INPUT} pr-20`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-pressed={showPassword}
              aria-controls="password"
              className="absolute top-1/2 right-1.5 h-10 -translate-y-1/2 rounded-xl px-3 text-sm text-sky transition hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-sky"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div aria-live="polite">
          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-signal/30 bg-signal/10 px-4 py-3 text-[15px] text-[#ffc2d3]"
            >
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-signal text-base font-medium text-deep shadow-[0_10px_40px_-10px_rgba(255,92,138,0.9),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#ff7aa0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? (
            <>
              <span className="size-4 rounded-full border-2 border-deep/30 border-t-deep motion-safe:animate-spin" />
              Logging in…
            </>
          ) : (
            <>
              Log in
              <Icon name="arrow" className="size-4" />
            </>
          )}
        </button>
      </form>

      <p className="mt-8 border-t border-white/8 pt-6 text-[15px] leading-relaxed text-white/55">
        No account yet, or forgot your password? Ask the owner of your organization to add you or
        reset it.
      </p>
    </div>
  );
}
