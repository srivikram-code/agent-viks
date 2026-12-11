"use client";
// Renders the 2x2 life matrix. Positions (x, y) and scores come from the backend;
// this component only maps 0..1 coordinates onto the square.
import { useState } from "react";
import { CATEGORY_COLOR, tint } from "@/lib/categories";
import type { CategoryStats, QuadrantPoint, TrackedCategory } from "@/lib/types";

interface Props {
  categories: CategoryStats[]; // backend order: Q1 TL, Q2 TR, Q3 BL, Q4 BR
  points: QuadrantPoint[];
  overall: number;
  hidden: Set<TrackedCategory>;
  selectedCategory: TrackedCategory | null;
  selectedActivity: string | null;
  freshIds: Set<string>;
  onSelectCategory: (c: TrackedCategory) => void;
  onSelectActivity: (id: string) => void;
  onMove: (activityId: string, to: TrackedCategory) => void;
}

const CORNERS = [
  { cls: "top-0 left-0 items-start text-left", at: "0% 0%", sx: -1, sy: -1 },
  { cls: "top-0 right-0 items-end text-right", at: "100% 0%", sx: 1, sy: -1 },
  { cls: "bottom-0 left-0 items-start text-left justify-end", at: "0% 100%", sx: -1, sy: 1 },
  { cls: "bottom-0 right-0 items-end text-right justify-end", at: "100% 100%", sx: 1, sy: 1 },
];

export function QuadrantMatrix(p: Props) {
  const [dragOver, setDragOver] = useState<TrackedCategory | null>(null);

  return (
    <div className="relative mx-auto w-full max-w-[640px]">
      {/* Y axis caption */}
      <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 text-[10.5px] font-medium tracking-[0.14em] text-ink-3 uppercase">
        ↑ More consistent
      </div>
      <div className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10.5px] font-medium tracking-[0.14em] text-ink-3 uppercase">
        More consistent ↓
      </div>

      <div className="relative aspect-square w-full overflow-visible rounded-[28px] bg-surface shadow-soft">
        {/* Quadrant regions */}
        <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 overflow-hidden rounded-[28px]">
          {p.categories.map((c, i) => {
            const color = CATEGORY_COLOR[c.category];
            const corner = CORNERS[i];
            const active = p.selectedCategory === c.category;
            const dim = p.hidden.has(c.category);
            return (
              <button
                key={c.category}
                onClick={() => p.onSelectCategory(c.category)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(c.category);
                }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(null);
                  const id = e.dataTransfer.getData("text/activity");
                  if (id) p.onMove(id, c.category);
                }}
                className="relative cursor-pointer text-left outline-none transition-[opacity,background] duration-500 focus-visible:ring-2 focus-visible:ring-inset"
                style={{
                  background: `radial-gradient(circle at ${corner.at}, ${tint(color, active || dragOver === c.category ? 20 : 11)}, transparent 72%)`,
                  opacity: dim ? 0.35 : 1,
                }}
                aria-label={`${c.label}: momentum ${c.momentum_score}`}
              >
                <div className={`absolute flex h-full w-full flex-col p-4 sm:p-6 ${corner.cls}`}>
                  <span className="text-[10.5px] font-semibold tracking-[0.12em] uppercase" style={{ color }}>
                    {c.quadrant} · {c.label}
                  </span>
                  <span className="tabular mt-0.5 font-serif text-[34px] leading-none text-ink sm:text-[46px]">
                    {c.momentum_score}
                  </span>
                  <span className="mt-1 hidden max-w-[180px] text-[11.5px] leading-snug text-ink-3 sm:block">{c.description}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Rings, momentum discs and axes */}
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            {CORNERS.map((c, i) => (
              <clipPath key={i} id={`q${i}`}>
                <rect x={c.sx < 0 ? 0 : 50} y={c.sy < 0 ? 0 : 50} width="50" height="50" />
              </clipPath>
            ))}
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink)" />
            </marker>
          </defs>
          {[12, 24, 36, 48].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="0.25" strokeDasharray="0.6 0.9" />
          ))}
          {p.categories.map((c, i) => {
            const color = CATEGORY_COLOR[c.category];
            const r = 7 + (43 * c.momentum_score) / 100;
            return (
              <circle
                key={c.category}
                className="momentum-disc"
                cx="50"
                cy="50"
                r={r}
                style={{ r } as React.CSSProperties}
                clipPath={`url(#q${i})`}
                fill={tint(color, p.hidden.has(c.category) ? 3 : 9)}
                stroke={tint(color, 55)}
                strokeWidth="0.35"
              />
            );
          })}
          <line x1="2" y1="50" x2="98" y2="50" stroke="var(--ink)" strokeWidth="0.3" markerStart="url(#arrow)" markerEnd="url(#arrow)" />
          <line x1="50" y1="2" x2="50" y2="98" stroke="var(--ink)" strokeWidth="0.3" markerStart="url(#arrow)" markerEnd="url(#arrow)" />
        </svg>

        {/* X axis captions on the centre line */}
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-[calc(100%+4px)] text-[10px] font-medium tracking-[0.14em] text-ink-3 uppercase">
          ← Impact
        </span>
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-[calc(100%+4px)] text-[10px] font-medium tracking-[0.14em] text-ink-3 uppercase">
          Impact →
        </span>

        {/* Activity markers */}
        {p.points
          .filter((pt) => !p.hidden.has(pt.category))
          .map((pt) => {
            const color = CATEGORY_COLOR[pt.category];
            const selected = p.selectedActivity === pt.activity_id;
            const flipX = pt.x > 0.62;
            const below = pt.y < 0.25;
            return (
              <div
                key={pt.activity_id}
                className={`group absolute z-10 ${p.freshIds.has(pt.activity_id) ? "animate-pop" : ""}`}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                  transform: "translate(-50%, -50%)",
                  transition: "left 0.8s cubic-bezier(.2,.8,.2,1), top 0.8s cubic-bezier(.2,.8,.2,1)",
                }}
              >
                <button
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/activity", pt.activity_id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    p.onSelectActivity(pt.activity_id);
                  }}
                  className="grid h-6 w-6 cursor-grab place-items-center rounded-full outline-none active:cursor-grabbing"
                  aria-label={`${pt.description}${pt.metric_label ? `, ${pt.metric_label}` : ""}`}
                >
                  <span
                    className="block rounded-full transition-all duration-300 group-hover:scale-125"
                    style={{
                      width: selected ? 14 : 11,
                      height: selected ? 14 : 11,
                      background: pt.needs_confirmation ? "var(--surface)" : color,
                      border: `2px ${pt.needs_confirmation ? "dashed" : "solid"} ${pt.needs_confirmation ? color : "var(--surface)"}`,
                      boxShadow: `0 0 0 ${selected ? 4 : 1}px ${tint(color, selected ? 30 : 50)}, 0 2px 6px ${tint(color, 35)}`,
                    }}
                  />
                </button>
                <div
                  className={`pointer-events-none absolute z-20 w-max max-w-[220px] rounded-xl bg-ink px-3 py-2 text-bg opacity-0 shadow-float transition-opacity duration-150 group-hover:opacity-100 ${
                    below ? "top-7" : "bottom-7"
                  } ${flipX ? "right-0" : "left-0"}`}
                >
                  <p className="text-[12.5px] font-medium leading-snug">{pt.description}</p>
                  <p className="tabular mt-0.5 text-[11px] opacity-70">
                    {[pt.metric_label, pt.day_label].filter(Boolean).join(" · ")}
                  </p>
                  <p className="tabular mt-1 text-[11px] opacity-70">
                    Impact {pt.impact_pct}% · Consistency {pt.consistency_pct}%
                  </p>
                  {pt.needs_confirmation && <p className="mt-1 text-[11px] text-family">Waiting for your confirmation</p>}
                </div>
              </div>
            );
          })}

        {/* Centre hub */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-[5] grid h-[68px] w-[68px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface shadow-soft sm:h-[84px] sm:w-[84px]">
          <div className="text-center">
            <div className="tabular font-serif text-[26px] leading-none sm:text-[32px]">{p.overall}</div>
            <div className="mt-0.5 text-[8.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">Momentum</div>
          </div>
        </div>
      </div>
    </div>
  );
}
