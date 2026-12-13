"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Icon } from "./icons";
import { cx, Panel, PanelHeader } from "./ui";

// Chart colors, validated for the dark navy panel (#0e2a46) with the dataviz palette checker:
// lightness band, chroma, colorblind separation and 3:1 contrast all pass.
export const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05"];
export const SENTIMENT_COLOR = { positive: "#338ced", neutral: "#5d7088", negative: "#eb6263" } as const;
export const ACCENT = "#8fd3ff";
const SURFACE = "#0e2a46";
const GRID = "rgb(255 255 255 / 0.07)";
const AXIS = "rgb(255 255 255 / 0.16)";
const TICK = "rgb(255 255 255 / 0.45)";

export interface Series {
  name: string;
  color: string;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceScale(max: number, ticks = 4, minStep = 0) {
  if (max <= 0) return { max: Math.max(1, minStep), step: Math.max(0.25, minStep) };
  const raw = Math.max(max / ticks, minStep);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  return { max: Math.ceil(max / step) * step, step };
}

const compact = (n: number) => (Math.abs(n) >= 10_000 ? `${Math.round(n / 1000)}K` : n.toLocaleString("en-US"));

/** Rect with 4px rounded top corners and a square baseline. */
function columnPath(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const W = 184;
  const left = Math.min(Math.max(x - W / 2, 0), Math.max(width - W, 0));
  return (
    <div
      role="status"
      className="popover pointer-events-none absolute z-10 rounded-2xl px-3.5 py-2.5 text-sm"
      style={{ left, top: Math.max(y - 12, 0), width: W, transform: "translateY(-100%)" }}
    >
      {children}
    </div>
  );
}

function TooltipRow({ color, name, value }: { color: string; name: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: color }} />
      <span className="font-semibold tabular-nums">{value}</span>
      <span className="truncate text-white/55">{name}</span>
    </div>
  );
}

export function Legend({ series, shape = "rect" }: { series: Series[]; shape?: "rect" | "line" }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-white/60">
      {series.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={shape === "rect" ? "size-2.5 rounded-[3px]" : "h-0.5 w-3.5 rounded-full"}
            style={{ background: s.color }}
          />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

// ---------- card with chart / table switch ----------

export interface TableData {
  head: string[];
  rows: (string | number)[][];
}

export function ChartCard({
  title,
  description,
  legend,
  table,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  legend?: ReactNode;
  table: TableData;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <Panel className={cx("flex flex-col p-5 sm:p-6", className)}>
      <PanelHeader
        title={title}
        description={description}
        action={
          <div className="flex items-center gap-2">
            {action}
            <div role="radiogroup" aria-label={`${title}: view`} className="well flex rounded-full p-0.5">
              {(["chart", "table"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  aria-label={v === "chart" ? "Chart view" : "Table view"}
                  onClick={() => setView(v)}
                  className={cx(
                    "grid size-7 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-sky",
                    view === v ? "bg-white/12 text-white" : "text-white/45 hover:text-white",
                  )}
                >
                  <Icon name={v === "chart" ? "chart" : "table"} className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
        }
      />
      {legend && view === "chart" && <div className="mt-4">{legend}</div>}
      <div className="mt-4 flex-1">
        {view === "chart" ? (
          children
        ) : (
          <div className="dash-scroll max-h-72 overflow-auto rounded-2xl border border-white/6">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[#0d2945] text-white/50">
                <tr>
                  {table.head.map((h, i) => (
                    <th key={h} scope="col" className={cx("px-3.5 py-2.5 font-medium", i > 0 && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {table.rows.map((row, r) => (
                  <tr key={r} className="border-t border-white/5">
                    {row.map((cell, i) => (
                      <td key={i} className={cx("px-3.5 py-2", i > 0 ? "text-right" : "text-white/75")}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}

// ---------- columns (single or stacked) ----------

export function ColumnChart({
  data,
  series,
  height = 240,
  emphasizeLast = false,
  format = compact,
}: {
  data: { label: string; values: number[] }[];
  series: Series[];
  height?: number;
  emphasizeLast?: boolean;
  format?: (n: number) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { top: 12, right: 4, bottom: 28, left: 36 };
  const plotW = Math.max(width - pad.left - pad.right, 0);
  const plotH = height - pad.top - pad.bottom;
  const totals = data.map((d) => d.values.reduce((a, b) => a + b, 0));
  // Counts: whole-number ticks only.
  const { max, step } = niceScale(Math.max(...totals, 1), 4, 1);
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(Math.min(24, band * 0.62), 2);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(plotW / 58, 1)));
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const stacked = series.length > 1;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" role="img" aria-label={`Column chart, ${data.length} periods`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={TICK} className="tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.left + band * i + (band - barW) / 2;
            const dim = (emphasizeLast && i !== data.length - 1 && active !== i) || (active !== null && active !== i);
            let base = 0;
            const segs = d.values.map((v, s) => {
              const y0 = y(base);
              base += v;
              const y1 = y(base);
              const isTop = d.values.slice(s + 1).every((n) => n === 0);
              // 2px surface gap between stacked segments.
              const h = Math.max(y0 - y1 - (stacked && s > 0 ? 2 : 0), 0);
              return v > 0 && h > 0 ? (
                <path
                  key={s}
                  d={isTop ? columnPath(x, y1, barW, h) : `M${x},${y1}h${barW}v${h}h${-barW}Z`}
                  fill={series[s].color}
                  opacity={dim ? 0.42 : 1}
                  className="transition-opacity"
                />
              ) : null;
            });
            return (
              <g key={d.label + i}>
                {segs}
                {(data.length - 1 - i) % labelEvery === 0 && (
                  <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize={11} fill={TICK}>
                    {d.label}
                  </text>
                )}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.label}: ${series.map((s, k) => `${format(d.values[k])} ${s.name}`).join(", ")}`}
                  className="cursor-default outline-none"
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
              </g>
            );
          })}
        </svg>
      )}
      {active !== null && width > 0 && (
        <Tooltip x={pad.left + band * active + band / 2} y={y(totals[active])} width={width}>
          <p className="mb-1 text-[13px] text-white/55">{data[active].label}</p>
          {series.map((s, k) => (
            <TooltipRow key={s.name} color={s.color} name={s.name} value={format(data[active].values[k])} />
          ))}
          {stacked && <p className="mt-1 border-t border-white/8 pt-1 text-[13px] text-white/55">Total {format(totals[active])}</p>}
        </Tooltip>
      )}
    </div>
  );
}

// ---------- lines ----------

export function LineChart({
  labels,
  series,
  height = 240,
  domain,
  format = (n) => n.toFixed(1),
  area = false,
  reference,
}: {
  labels: string[];
  series: (Series & { values: (number | null)[] })[];
  height?: number;
  domain?: [number, number];
  format?: (n: number) => string;
  area?: boolean;
  reference?: { value: number; label: string };
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pad = { top: 14, right: 16, bottom: 28, left: 40 };
  const plotW = Math.max(width - pad.left - pad.right, 0);
  const plotH = height - pad.top - pad.bottom;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const [lo, hi] = domain ?? [0, niceScale(Math.max(...all, 1)).max];
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) / 4) * i);
  const n = labels.length;
  const x = (i: number) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => pad.top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(plotW / 58, 1)));

  const path = (values: (number | null)[]) => {
    let d = "";
    let pen = false;
    values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - box.left) / Math.max(box.width, 1);
    setActive(Math.round(rel * (n - 1)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => Math.min((a ?? -1) + 1, n - 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max((a ?? n) - 1, 0));
    else return;
    e.preventDefault();
  };
  const single = series.length === 1;

  return (
    <div
      ref={ref}
      className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky/50"
      style={{ height }}
      tabIndex={0}
      aria-label="Line chart. Use the left and right arrow keys to read values."
      onKeyDown={onKey}
      onFocus={() => setActive((a) => a ?? n - 1)}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" aria-hidden>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={i === 0 ? AXIS : GRID} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={TICK} className="tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {/* Count from the end so the latest period always has its label. */}
          {labels.map((l, i) =>
            (n - 1 - i) % labelEvery === 0 ? (
              <text key={i} x={x(i)} y={height - 8} textAnchor={i === n - 1 ? "end" : i === 0 ? "start" : "middle"} fontSize={11} fill={TICK}>
                {l}
              </text>
            ) : null,
          )}
          {reference && (
            <g>
              <line x1={pad.left} x2={width - pad.right} y1={y(reference.value)} y2={y(reference.value)} stroke="rgb(255 255 255 / 0.45)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={pad.left + 6} y={y(reference.value) - 6} fontSize={11} fill="rgb(255 255 255 / 0.6)">
                {reference.label} {format(reference.value)}
              </text>
            </g>
          )}
          {series.map((s) => (
            <g key={s.name}>
              {area && (
                <path
                  d={`${path(s.values)}L${x(n - 1)},${y(lo)}L${x(0)},${y(lo)}Z`}
                  fill={s.color}
                  opacity={0.1}
                />
              )}
              <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}
          {/* End markers, and the value at the end for a single series. */}
          {series.map((s) => {
            const last = s.values.at(-1);
            if (last == null) return null;
            return (
              <g key={s.name}>
                <circle cx={x(n - 1)} cy={y(last)} r={4} fill={s.color} stroke={SURFACE} strokeWidth={2} />
                {single && active === null && (
                  <text x={x(n - 1) - 8} y={y(last) - 10} textAnchor="end" fontSize={12} fontWeight={600} fill="white">
                    {format(last)}
                  </text>
                )}
              </g>
            );
          })}
          {active !== null && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotH} stroke="rgb(255 255 255 / 0.3)" />
              {series.map((s) => {
                const v = s.values[active];
                return v == null ? null : (
                  <circle key={s.name} cx={x(active)} cy={y(v)} r={4.5} fill={s.color} stroke={SURFACE} strokeWidth={2} />
                );
              })}
            </g>
          )}
          <rect
            x={pad.left - 12}
            y={pad.top}
            width={plotW + 24}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
      )}
      {active !== null && width > 0 && (
        <Tooltip
          x={x(active)}
          y={Math.min(...series.map((s) => (s.values[active] == null ? pad.top + plotH : y(s.values[active]!))))}
          width={width}
        >
          <p className="mb-1 text-[13px] text-white/55">{labels[active]}</p>
          {series.map((s) => (
            <TooltipRow
              key={s.name}
              color={s.color}
              name={s.name}
              value={s.values[active] == null ? "–" : format(s.values[active]!)}
            />
          ))}
        </Tooltip>
      )}
    </div>
  );
}

// ---------- small figures ----------

export function Sparkline({ values, color = ACCENT, className = "h-9 w-full" }: { values: number[]; color?: string; className?: string }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => [(i / Math.max(values.length - 1, 1)) * 100, 30 - ((v - min) / (max - min || 1)) * 26 - 2]);
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={className} aria-hidden>
      <path d={`${d}L100,32L0,32Z`} fill={color} opacity={0.1} />
      <path d={d} fill="none" stroke={color} strokeOpacity={0.8} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Tall segmented bar: one whole split into up to six parts, shares printed inside when they fit. */
export function SegmentedBar({ parts, label }: { parts: (Series & { value: number })[]; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const shown = parts.filter((p) => p.value > 0);
  const usable = width - 2 * (shown.length - 1);
  return (
    <div className="relative">
      <div ref={ref} role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${Math.round((p.value / total) * 100)}%`).join(", ")}`} className="flex h-7 gap-0.5">
        {shown.map((p, i) => {
          const share = (p.value / total) * 100;
          const w = (usable * p.value) / total;
          return (
            <div
              key={p.name}
              tabIndex={0}
              aria-label={`${p.name}: ${p.value} (${Math.round(share)}%)`}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="flex items-center rounded-[4px] px-2 text-[12px] font-semibold text-white outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white/60"
              style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
            >
              {w > 44 && `${Math.round(share)}%`}
            </div>
          );
        })}
      </div>
      {active !== null && shown[active] && (
        <div role="status" className="popover pointer-events-none absolute top-9 left-0 z-10 rounded-2xl px-3.5 py-2 text-sm">
          <TooltipRow
            color={shown[active].color}
            name={shown[active].name}
            value={`${shown[active].value} · ${Math.round((shown[active].value / total) * 100)}%`}
          />
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars with the value at the tip. */
export function BarList({
  rows,
  color = ACCENT,
  format = (n: number) => String(n),
  max,
}: {
  rows: { label: ReactNode; value: number; key: string; color?: string }[];
  color?: string;
  format?: (n: number) => string;
  max?: number;
}) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]">
          <span className="truncate text-white/75">{r.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
              <span
                className="block h-full rounded-full transition-[width] duration-500"
                style={{ width: `${(r.value / top) * 100}%`, background: r.color ?? color }}
              />
            </span>
            <span className="w-10 text-right font-medium tabular-nums">{format(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
