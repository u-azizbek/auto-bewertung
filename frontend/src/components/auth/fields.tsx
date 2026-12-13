"use client";

import { useState, useSyncExternalStore, type InputHTMLAttributes, type ReactNode } from "react";

import { Icon } from "@/components/home/icons";

export const INPUT =
  "h-13 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white shadow-[inset_0_2px_8px_rgba(0,0,0,0.25)] transition outline-none placeholder:text-white/35 focus:border-sky/60 focus:ring-4 focus:ring-sky/15";

/** Only same-site paths, so `?next=` can't send people to another website. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/dashboard";
}

export function nextPath(): string {
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

const noSubscription = () => () => {};

/** One query parameter of the current URL; null while rendering on the server. */
export function useQueryParam(name: string): string | null {
  const search = useSyncExternalStore(
    noSubscription,
    () => window.location.search,
    () => "",
  );
  return new URLSearchParams(search).get(name);
}

/** Where to go after signing in, from `?next=`. */
export function useNext(): string {
  return safeNext(useQueryParam("next"));
}

export function Field({
  id,
  label,
  hint,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-[15px] font-medium text-white/85">
        {label}
      </label>
      <input
        id={id}
        name={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={INPUT}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-white/45">
          {hint}
        </p>
      )}
    </div>
  );
}

export function PasswordField({
  autoComplete,
  hint,
  minLength,
}: {
  autoComplete: "current-password" | "new-password";
  hint?: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor="password" className="block text-[15px] font-medium text-white/85">
        Password
      </label>
      <div className="relative">
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={hint ? "password-hint" : undefined}
          required
          className={`${INPUT} pr-20`}
        />
        <button
          type="button"
          onClick={() => setVisible((s) => !s)}
          aria-pressed={visible}
          aria-controls="password"
          className="absolute top-1/2 right-1.5 h-10 -translate-y-1/2 rounded-xl px-3 text-sm text-sky transition hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-sky"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <p id="password-hint" className="text-sm text-white/45">
          {hint}
        </p>
      )}
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div aria-live="polite">
      {children && (
        <p
          role="alert"
          className="rounded-2xl border border-signal/30 bg-signal/10 px-4 py-3 text-[15px] text-[#ffc2d3]"
        >
          {children}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({
  busy,
  label,
  busyLabel,
}: {
  busy: boolean;
  label: string;
  busyLabel: string;
}) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-signal text-base font-medium text-deep shadow-[0_10px_40px_-10px_rgba(255,92,138,0.9),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#ff7aa0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky disabled:cursor-wait disabled:opacity-70"
    >
      {busy ? (
        <>
          <span className="size-4 rounded-full border-2 border-deep/30 border-t-deep motion-safe:animate-spin" />
          {busyLabel}
        </>
      ) : (
        <>
          {label}
          <Icon name="arrow" className="size-4" />
        </>
      )}
    </button>
  );
}

/** "Continue with Google" plus an "or" divider below it. A plain link: the API redirects. */
export function GoogleSignIn({ next }: { next: string }) {
  return (
    <>
      <a
        href={`/api/v1/auth/google/start?${new URLSearchParams({ next })}`}
        className="inline-flex h-13 w-full items-center justify-center gap-3 rounded-full border border-[#8e918f] bg-[#131314] text-base font-medium text-[#e3e3e3] transition hover:bg-[#1f1f21] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky"
      >
        <GoogleLogo />
        Continue with Google
      </a>
      <div className="my-7 flex items-center gap-4 text-sm text-white/40" aria-hidden>
        <span className="h-px flex-1 bg-white/10" />
        or with email
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
