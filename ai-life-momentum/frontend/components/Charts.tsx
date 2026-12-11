"use client";
// Pure renderers: values (0-100) arrive from the backend and are only scaled to pixels.
import { useState } from "react";
import type { TrendPoint } from "@/lib/types";

export function Sparkline({ points, color }: { points: TrendPoint[]; color: string }) {
  if (points.length < 2) return null;
  const w = 120;
  const h = 32;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, h - 2 - (p.value / 100) * (h - 4)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity="0.08" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} />
    </svg>
  );
}

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return null;
  const w = 600;
  const h = 160;
  const pad = { l: 28, r: 8, t: 10, b: 22 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const xy = points.map((p, i) => [pad.l + (i / (points.length - 1)) * iw, pad.t + ih - (p.value / 100) * ih]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const ticks = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const hp = hover !== null ? xy[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" onMouseLeave={() => setHover(null)} role="img" aria-label="Overall momentum trend">
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--ink)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--ink)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 50, 100].map((v) => {
          const y = pad.t + ih - (v / 100) * ih;
          return (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={y} y2={y} stroke="var(--line)" strokeDasharray={v ? "3 4" : undefined} />
              <text x={pad.l - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--ink-3)" className="tabular">
                {v}
              </text>
            </g>
          );
        })}
        {ticks.map((i) => (
          <text key={i} x={xy[i][0]} y={h - 4} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="10" fill="var(--ink-3)">
            {points[i].label}
          </text>
        ))}
        <path d={`${line} L${xy[xy.length - 1][0]},${pad.t + ih} L${pad.l},${pad.t + ih} Z`} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
        {hp && (
          <>
            <line x1={hp[0]} x2={hp[0]} y1={pad.t} y2={pad.t + ih} stroke="var(--line)" />
            <circle cx={hp[0]} cy={hp[1]} r="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.75" />
          </>
        )}
        {xy.map(([x], i) => (
          <rect
            key={i}
            x={x - iw / (points.length - 1) / 2}
            y={pad.t}
            width={iw / (points.length - 1)}
            height={ih}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
      </svg>
      {hover !== null && hp && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[11px] text-bg shadow-float"
          style={{ left: `${(hp[0] / w) * 100}%`, top: 0 }}
        >
          <span className="opacity-70">{points[hover].label}</span> <span className="tabular font-semibold">{points[hover].value}</span>
        </div>
      )}
    </div>
  );
}
