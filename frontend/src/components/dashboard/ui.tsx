"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";

import { Icon, type IconName } from "./icons";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- layout ----------

export function PageHeader({
  title,
  highlight,
  description,
  actions,
}: {
  title: string;
  highlight?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-light tracking-tight text-balance sm:text-[32px]">
          {title}
          {highlight && (
            <>
              <span className="text-ink/30"> · </span>
              <span className="bg-linear-to-r from-brand to-[#dbeafe] bg-clip-text text-transparent">{highlight}</span>
            </>
          )}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-ink/55">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={cx("panel rounded-3xl", className)} {...rest}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description?: string;
  icon?: IconName;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <IconBadge name={icon} />}
        <div className="min-w-0">
          <h2 className="text-[17px] font-medium">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink/50">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

const ICON_TONES = {
  brand: "border-brand/25 from-brand/25 to-brand/5 text-brand shadow-[0_0_28px_-10px_rgba(37,99,235,0.32)]",
  action: "border-action/25 from-action/25 to-action/5 text-brand shadow-[0_0_28px_-10px_rgba(37,99,235,0.32)]",
  good: "border-success/25 from-success/20 to-success/5 text-success",
  warning: "border-warning/25 from-warning/20 to-warning/5 text-warning",
  critical: "border-error/25 from-error/20 to-error/5 text-error",
};

export function IconBadge({
  name,
  tone = "brand",
  size = "md",
}: {
  name: IconName;
  tone?: keyof typeof ICON_TONES;
  size?: "sm" | "md" | "lg";
}) {
  const dims = { sm: "size-8 rounded-xl", md: "size-10 rounded-2xl", lg: "size-12 rounded-2xl" }[size];
  return (
    <span className={cx("grid shrink-0 place-items-center border bg-linear-to-br", dims, ICON_TONES[tone])}>
      <Icon name={name} className={size === "sm" ? "size-4" : "size-5"} />
    </span>
  );
}

// ---------- buttons ----------

const BUTTON_BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50";
const BUTTON_VARIANTS = {
  primary:
    "bg-action text-white shadow-[0_10px_30px_-12px_rgba(37,99,235,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-action-hover",
  brand: "bg-brand text-white shadow-[0_10px_30px_-12px_rgba(37,99,235,0.36),inset_0_1px_0_rgba(255,255,255,0.5)] hover:bg-brand-hover",
  secondary:
    "border border-ink/10 bg-ink/[0.06] text-ink/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-ink/10",
  ghost: "text-ink/70 hover:bg-ink/8 hover:text-ink",
  danger: "border border-error/25 bg-error/10 text-error hover:bg-error/20",
};
const BUTTON_SIZES = { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", icon: "size-10" };

type ButtonStyle = { variant?: keyof typeof BUTTON_VARIANTS; size?: keyof typeof BUTTON_SIZES; icon?: IconName };

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ButtonStyle & ComponentProps<"button">) {
  return (
    <button type="button" className={cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)} {...rest}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ButtonStyle & ComponentProps<typeof Link>) {
  return (
    <Link className={cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)} {...rest}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </Link>
  );
}

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <span aria-hidden className={cx("rounded-full border-2 border-current/25 border-t-current motion-safe:animate-spin", className)} />;
}

// ---------- badges ----------

const BADGE_TONES = {
  good: "bg-success/12 text-success ring-success/20",
  warning: "bg-warning/12 text-warning ring-warning/20",
  critical: "bg-error/12 text-error ring-error/25",
  info: "bg-brand/12 text-brand ring-brand/20",
  neutral: "bg-ink/6 text-ink/65 ring-ink/10",
  action: "bg-action/15 text-brand-ink ring-action/25",
};
export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = "neutral", icon, children }: { tone?: BadgeTone; icon?: IconName; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ring-1 ring-inset", BADGE_TONES[tone])}>
      {icon && <Icon name={icon} className="size-3.5" />}
      {children}
    </span>
  );
}

export function CountPill({ count, tone = "action" }: { count: number; tone?: "action" | "brand" | "muted" }) {
  if (count <= 0) return null;
  const tones = {
    action: "bg-action text-white",
    brand: "bg-brand/20 text-brand",
    muted: "bg-ink/10 text-ink/70",
  };
  return (
    <span className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[12px] font-semibold tabular-nums", tones[tone])}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

// ---------- stat tile ----------

export function Delta({
  value,
  suffix = "",
  goodWhenUp = true,
  label = "vs previous period",
  digits = 1,
}: {
  value: number;
  suffix?: string;
  goodWhenUp?: boolean;
  label?: string;
  digits?: number;
}) {
  if (!Number.isFinite(value)) return null;
  const flat = Math.abs(value) < 10 ** -digits / 2;
  const good = flat ? null : value > 0 === goodWhenUp;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-[13px]">
      <span
        className={cx(
          "inline-flex items-center gap-0.5 font-medium",
          good === null ? "text-ink/55" : good ? "text-success" : "text-error",
        )}
      >
        {!flat && <Icon name={value > 0 ? "trendUp" : "trendDown"} className="size-3.5" />}
        {flat ? "No change" : `${value > 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}${suffix}`}
      </span>
      <span className="text-ink/40">{label}</span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  unit,
  icon,
  tone = "brand",
  children,
  footer,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  icon: IconName;
  tone?: keyof typeof ICON_TONES;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Panel className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm text-ink/55">{label}</span>
        <IconBadge name={icon} tone={tone} size="sm" />
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className="text-[34px] leading-none font-semibold tracking-tight">{value}</span>
        {unit && <span className="text-[15px] text-ink/45">{unit}</span>}
      </p>
      {children}
      {footer && <div className="mt-auto border-t border-ink/6 pt-3">{footer}</div>}
    </Panel>
  );
}

/** Thin progress meter on a same-hue track. */
export function Meter({ value, tone = "brand", label }: { value: number; tone?: "brand" | "good" | "warning" | "critical"; label: string }) {
  const fill = { brand: "bg-brand", good: "bg-success", warning: "bg-warning", critical: "bg-error" }[tone];
  const track = { brand: "bg-brand/15", good: "bg-success/15", warning: "bg-warning/15", critical: "bg-error/15" }[tone];
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className={cx("h-2 overflow-hidden rounded-full", track)}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", fill)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

// ---------- form controls ----------

export const INPUT =
  "well h-11 w-full rounded-2xl px-4 text-[15px] text-ink transition outline-none placeholder:text-ink/30 focus:border-brand/50 focus:ring-4 focus:ring-brand/12";

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[15px] font-medium text-ink/90">
          {label}
        </label>
        {description && <p className="mt-0.5 text-sm text-ink/50">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50",
          checked ? "border-brand/40 bg-brand/80 shadow-[0_0_20px_-4px_rgba(37,99,235,0.32)]" : "well",
        )}
      >
        <span
          className={cx(
            "absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.3)] transition-[left]",
            checked ? "left-[calc(100%-1.5rem)]" : "left-1",
          )}
        />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="well inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1 dash-scroll">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-brand",
              size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-sm",
              active
                ? "bg-surface text-ink shadow-[0_1px_3px_rgba(15,23,42,0.12)] ring-1 ring-line"
                : "text-ink/55 hover:text-ink",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cx("rounded-full px-1.5 text-[12px] tabular-nums", active ? "bg-brand/20 text-brand" : "bg-ink/8 text-ink/50")}>
                {o.count.toLocaleString("en-US")}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
  icon,
  className,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
  icon?: IconName;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <span className={cx("relative inline-flex", disabled && "opacity-60", className)}>
      {icon && <Icon name={icon} className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink/45" />}
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cx(INPUT, "h-10 w-full cursor-pointer disabled:cursor-not-allowed appearance-none rounded-full pr-9 text-sm", icon ? "pl-9" : "pl-4")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-ground">
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink/45" />
    </span>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  shortcut = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
  /** Press "/" anywhere on the page to jump into this field. */
  shortcut?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  return (
    <span className={cx("group/search relative inline-flex", className)}>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink/45" />
      <input
        ref={ref}
        type="search"
        aria-label={placeholder}
        aria-keyshortcuts={shortcut ? "/" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !value) e.currentTarget.blur();
        }}
        placeholder={placeholder}
        className={cx(INPUT, "h-10 rounded-full pl-10 text-sm", shortcut && "pr-10")}
      />
      {shortcut && !value && (
        <kbd
          aria-hidden
          title="Press / to search"
          className="pointer-events-none absolute top-1/2 right-3 grid h-6 min-w-6 -translate-y-1/2 place-items-center rounded-md border border-ink/10 bg-ink/[0.04] px-1.5 font-mono text-xs text-ink/50 group-focus-within/search:hidden"
        >
          /
        </kbd>
      )}
    </span>
  );
}

// ---------- people & misc ----------

const AVATAR_TINTS = [
  "from-brand/50 to-brand/10",
  "from-action/45 to-action/10",
  "from-success/45 to-success/10",
  "from-warning/45 to-warning/10",
  "from-violet-500/45 to-violet-500/10",
];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .filter((c) => c && /\p{L}/u.test(c))
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const tint = AVATAR_TINTS[[...name].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATAR_TINTS.length];
  return (
    <span
      aria-hidden
      className={cx(
        "grid shrink-0 place-items-center rounded-full bg-linear-to-br font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]",
        tint,
        size === "sm" ? "size-8 text-[12px]" : "size-10 text-sm",
      )}
    >
      {initials || "?"}
    </span>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <IconBadge name={icon} size="lg" />
      <h3 className="mt-4 text-lg font-medium">{title}</h3>
      <p className="mt-1 max-w-sm text-[15px] text-ink/50">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Native <dialog> with the panel look. Closes on Escape and backdrop click. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="modal-title"
      className="popover m-auto w-[min(560px,calc(100vw-2rem))] rounded-3xl p-0 text-ink backdrop:bg-ink/30 backdrop:backdrop-blur-sm"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-xl font-medium">
              {title}
            </h2>
            {description && <p className="mt-1 text-[15px] text-ink/55">{description}</p>}
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" icon="x" onClick={onClose} />
        </div>
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="flex justify-end gap-2 border-t border-ink/8 px-6 py-4 sm:px-7">{footer}</div>}
    </dialog>
  );
}

/** Placeholder blocks while a page's data loads. */
export function LoadingBlocks({ rows = 2, tiles = 4 }: { rows?: number; tiles?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      {tiles > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className="panel h-36 animate-pulse rounded-3xl" />
          ))}
        </div>
      )}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="panel h-72 animate-pulse rounded-3xl" />
      ))}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <Panel className="border-error/20 p-5">
      <p className="flex items-center gap-2 text-sm text-error">
        <Icon name="alert" className="size-4" />
        Couldn&apos;t load this page: {message}. Try reloading.
      </p>
    </Panel>
  );
}

/** Treats null (no data) as NaN, which the formatters show as "–". */
export const num = (n: number | null | undefined) => (n == null ? Number.NaN : n);
