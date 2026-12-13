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
              <span className="text-white/30"> · </span>
              <span className="bg-linear-to-r from-sky to-[#d6f1ff] bg-clip-text text-transparent">{highlight}</span>
            </>
          )}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-white/55">{description}</p>}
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
          {description && <p className="mt-0.5 text-sm text-white/50">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

const ICON_TONES = {
  sky: "border-sky/25 from-sky/25 to-sky/5 text-sky shadow-[0_0_28px_-10px_rgba(143,211,255,0.8)]",
  signal: "border-signal/25 from-signal/25 to-signal/5 text-signal shadow-[0_0_28px_-10px_rgba(255,92,138,0.8)]",
  good: "border-emerald-300/25 from-emerald-300/20 to-emerald-300/5 text-emerald-300",
  warning: "border-amber-300/25 from-amber-300/20 to-amber-300/5 text-amber-300",
  critical: "border-red-300/25 from-red-300/20 to-red-300/5 text-red-300",
};

export function IconBadge({
  name,
  tone = "sky",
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
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-50";
const BUTTON_VARIANTS = {
  primary:
    "bg-signal text-deep shadow-[0_10px_30px_-12px_rgba(255,92,138,0.9),inset_0_1px_0_rgba(255,255,255,0.45)] hover:bg-[#ff7aa0]",
  sky: "bg-sky text-deep shadow-[0_10px_30px_-12px_rgba(143,211,255,0.9),inset_0_1px_0_rgba(255,255,255,0.5)] hover:bg-[#a9ddff]",
  secondary:
    "border border-white/10 bg-white/[0.06] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-white/10",
  ghost: "text-white/70 hover:bg-white/8 hover:text-white",
  danger: "border border-red-300/25 bg-red-400/10 text-red-200 hover:bg-red-400/20",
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
  good: "bg-emerald-400/12 text-emerald-300 ring-emerald-300/20",
  warning: "bg-amber-400/12 text-amber-200 ring-amber-300/20",
  critical: "bg-red-400/12 text-red-200 ring-red-300/25",
  info: "bg-sky/12 text-sky ring-sky/20",
  neutral: "bg-white/6 text-white/65 ring-white/10",
  signal: "bg-signal/15 text-[#ffb3c8] ring-signal/25",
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

export function CountPill({ count, tone = "signal" }: { count: number; tone?: "signal" | "sky" | "muted" }) {
  if (count <= 0) return null;
  const tones = {
    signal: "bg-signal text-deep",
    sky: "bg-sky/20 text-sky",
    muted: "bg-white/10 text-white/70",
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
          good === null ? "text-white/55" : good ? "text-emerald-300" : "text-red-300",
        )}
      >
        {!flat && <Icon name={value > 0 ? "trendUp" : "trendDown"} className="size-3.5" />}
        {flat ? "No change" : `${value > 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}${suffix}`}
      </span>
      <span className="text-white/40">{label}</span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  unit,
  icon,
  tone = "sky",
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
        <span className="text-sm text-white/55">{label}</span>
        <IconBadge name={icon} tone={tone} size="sm" />
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className="text-[34px] leading-none font-semibold tracking-tight">{value}</span>
        {unit && <span className="text-[15px] text-white/45">{unit}</span>}
      </p>
      {children}
      {footer && <div className="mt-auto border-t border-white/6 pt-3">{footer}</div>}
    </Panel>
  );
}

/** Thin progress meter on a same-hue track. */
export function Meter({ value, tone = "sky", label }: { value: number; tone?: "sky" | "good" | "warning" | "critical"; label: string }) {
  const fill = { sky: "bg-sky", good: "bg-emerald-400", warning: "bg-amber-300", critical: "bg-red-400" }[tone];
  const track = { sky: "bg-sky/15", good: "bg-emerald-400/15", warning: "bg-amber-300/15", critical: "bg-red-400/15" }[tone];
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className={cx("h-2 overflow-hidden rounded-full", track)}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", fill)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

// ---------- form controls ----------

export const INPUT =
  "well h-11 w-full rounded-2xl px-4 text-[15px] text-white transition outline-none placeholder:text-white/30 focus:border-sky/50 focus:ring-4 focus:ring-sky/12";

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
        <label htmlFor={id} className="text-[15px] font-medium text-white/90">
          {label}
        </label>
        {description && <p className="mt-0.5 text-sm text-white/50">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:opacity-50",
          checked ? "border-sky/40 bg-sky/80 shadow-[0_0_20px_-4px_rgba(143,211,255,0.8)]" : "well",
        )}
      >
        <span
          className={cx(
            "absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.4)] transition-[left]",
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
              "inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-sky",
              size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-sm",
              active
                ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_-4px_rgba(0,0,0,0.6)]"
                : "text-white/55 hover:text-white",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cx("rounded-full px-1.5 text-[12px] tabular-nums", active ? "bg-sky/20 text-sky" : "bg-white/8 text-white/50")}>
                {o.count}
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
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
  icon?: IconName;
  className?: string;
}) {
  return (
    <span className={cx("relative inline-flex", className)}>
      {icon && <Icon name={icon} className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45" />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(INPUT, "h-10 w-full cursor-pointer appearance-none rounded-full pr-9 text-sm", icon ? "pl-9" : "pl-4")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-deep">
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-white/45" />
    </span>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <span className={cx("relative inline-flex", className)}>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45" />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cx(INPUT, "h-10 rounded-full pl-10 text-sm")}
      />
    </span>
  );
}

// ---------- people & misc ----------

const AVATAR_TINTS = [
  "from-sky/50 to-sky/10",
  "from-signal/45 to-signal/10",
  "from-emerald-300/45 to-emerald-300/10",
  "from-amber-300/45 to-amber-300/10",
  "from-violet-300/45 to-violet-300/10",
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
        "grid shrink-0 place-items-center rounded-full bg-linear-to-br font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]",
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
      <p className="mt-1 max-w-sm text-[15px] text-white/50">{body}</p>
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
      className="popover m-auto w-[min(560px,calc(100vw-2rem))] rounded-3xl p-0 text-white backdrop:bg-abyss/70 backdrop:backdrop-blur-sm"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-xl font-medium">
              {title}
            </h2>
            {description && <p className="mt-1 text-[15px] text-white/55">{description}</p>}
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" icon="x" onClick={onClose} />
        </div>
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="flex justify-end gap-2 border-t border-white/8 px-6 py-4 sm:px-7">{footer}</div>}
    </dialog>
  );
}
