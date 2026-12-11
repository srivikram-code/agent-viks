"use client";
// Decorative welcome illustration shown on the metrics side until the first
// conversation. The dots are ornamental only: no data, no numbers.
import { ArrowLeft } from "lucide-react";
import { CATEGORY_COLOR, tint } from "@/lib/categories";
import type { TrackedCategory } from "@/lib/types";

const QUADRANTS: { cat: TrackedCategory; q: string; label: string; line: string; at: string; cls: string }[] = [
  { cat: "CAREER_BUILDING", q: "Q1", label: "Career Building", line: "Learning, skills, work that compounds", at: "0% 0%", cls: "top-0 left-0 items-start text-left" },
  { cat: "SAVINGS", q: "Q2", label: "Savings", line: "Money saved, invested or not spent", at: "100% 0%", cls: "top-0 right-0 items-end text-right" },
  { cat: "HEALTHY_LIFE", q: "Q3", label: "Healthy Life", line: "Movement, rest and good food", at: "0% 100%", cls: "bottom-0 left-0 items-start text-left justify-end" },
  { cat: "FAMILY_TIME", q: "Q4", label: "Family Time", line: "Present, unhurried time together", at: "100% 100%", cls: "bottom-0 right-0 items-end text-right justify-end" },
];

// [x%, y%, size px, quadrant index]
const ORNAMENT: [number, number, number, number][] = [
  [30, 38, 10, 0], [18, 30, 8, 0], [38, 22, 12, 0],
  [66, 36, 12, 1], [80, 24, 9, 1], [72, 42, 7, 1],
  [26, 64, 9, 2], [36, 74, 12, 2],
  [64, 70, 10, 3], [78, 62, 12, 3], [70, 82, 8, 3],
];

export function MetricsIntro() {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[680px] flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-[11px] font-semibold tracking-[0.16em] text-ink-3 uppercase animate-rise">Your momentum map</p>
      <h2 className="mt-3 font-serif text-[38px] leading-[1.05] tracking-tight text-ink animate-rise sm:text-[46px]" style={{ animationDelay: "60ms" }}>
        See where your life is
        <br />
        <em>gaining momentum.</em>
      </h2>

      {/* Illustration */}
      <div className="relative mt-10 aspect-square w-full max-w-[420px] animate-rise" style={{ animationDelay: "140ms" }} aria-hidden>
        <div className="absolute -inset-10 rounded-full opacity-60 blur-3xl" style={{
          background: `conic-gradient(from 45deg, ${tint("var(--savings)", 18)}, ${tint("var(--family)", 18)}, ${tint("var(--health)", 18)}, ${tint("var(--career)", 18)}, ${tint("var(--savings)", 18)})`,
        }} />
        <div className="relative h-full w-full overflow-hidden rounded-[28px] bg-surface shadow-float">
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
            {QUADRANTS.map((q) => (
              <div key={q.cat} className="relative" style={{ background: `radial-gradient(circle at ${q.at}, ${tint(CATEGORY_COLOR[q.cat], 16)}, transparent 75%)` }}>
                <div className={`absolute flex h-full w-full flex-col p-4 ${q.cls}`}>
                  <span className="text-[9.5px] font-semibold tracking-[0.12em] uppercase" style={{ color: CATEGORY_COLOR[q.cat] }}>
                    {q.q} · {q.label}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
            <defs>
              <marker id="introArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--ink)" />
              </marker>
            </defs>
            <g className="intro-spin" style={{ transformOrigin: "50px 50px" }}>
              {[14, 26, 38, 50].map((r) => (
                <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="0.3" strokeDasharray="0.6 1.1" />
              ))}
            </g>
            {/* growing quarter arcs */}
            {QUADRANTS.map((q, i) => {
              const r = [24, 30, 18, 26][i];
              const sx = i % 2 ? 1 : -1;
              const sy = i < 2 ? -1 : 1;
              return (
                <path
                  key={q.cat}
                  className="intro-breathe"
                  style={{ animationDelay: `${i * 0.6}s`, transformOrigin: "50px 50px" }}
                  d={`M50,50 L${50 + sx * r},50 A${r},${r} 0 0 ${sx * sy > 0 ? 1 : 0} 50,${50 + sy * r} Z`}
                  fill={tint(CATEGORY_COLOR[q.cat], 10)}
                  stroke={tint(CATEGORY_COLOR[q.cat], 50)}
                  strokeWidth="0.35"
                />
              );
            })}
            <line x1="3" y1="50" x2="97" y2="50" stroke="var(--ink)" strokeWidth="0.3" markerStart="url(#introArrow)" markerEnd="url(#introArrow)" />
            <line x1="50" y1="3" x2="50" y2="97" stroke="var(--ink)" strokeWidth="0.3" markerStart="url(#introArrow)" markerEnd="url(#introArrow)" />
          </svg>

          {ORNAMENT.map(([x, y, s, qi], i) => {
            const color = CATEGORY_COLOR[QUADRANTS[qi].cat];
            return (
              <span
                key={i}
                className="intro-float absolute rounded-full"
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  width: s,
                  height: s,
                  marginLeft: -s / 2,
                  marginTop: -s / 2,
                  background: color,
                  border: "2px solid var(--surface)",
                  boxShadow: `0 0 0 1px ${tint(color, 50)}, 0 3px 10px ${tint(color, 40)}`,
                  animationDelay: `${(i * 0.37) % 3}s, ${0.3 + i * 0.07}s`,
                }}
              />
            );
          })}

          <div className="absolute top-1/2 left-1/2 grid h-[64px] w-[64px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface shadow-soft">
            <svg width="26" height="26" viewBox="0 0 22 22">
              <rect x="1" y="1" width="9" height="9" rx="2.5" fill="var(--career)" />
              <rect x="12" y="1" width="9" height="9" rx="2.5" fill="var(--savings)" />
              <rect x="1" y="12" width="9" height="9" rx="2.5" fill="var(--health)" />
              <rect x="12" y="12" width="9" height="9" rx="2.5" fill="var(--family)" />
            </svg>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-10 grid w-full max-w-[460px] grid-cols-2 gap-x-6 gap-y-4 text-left animate-rise" style={{ animationDelay: "220ms" }}>
        {QUADRANTS.map((q) => (
          <div key={q.cat} className="flex gap-2.5">
            <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[q.cat] }} />
            <div>
              <p className="text-[13px] font-medium text-ink">{q.label}</p>
              <p className="text-[12px] leading-snug text-ink-3">{q.line}</p>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-10 flex items-center gap-2 text-[13px] text-ink-2 animate-rise" style={{ animationDelay: "300ms" }}>
        <ArrowLeft size={14} className="hidden lg:block" />
        Tell me what you did today. Each activity lands here as a dot.
      </p>
    </div>
  );
}
