"use client";
import { Info, X } from "lucide-react";
import { useState } from "react";
import { CATEGORY_COLOR, tint } from "@/lib/categories";
import type { ActivityView, Category, Dashboard, Period, TrackedCategory } from "@/lib/types";
import { ActivityRow } from "./ChatMessages";
import { Sparkline, TrendChart } from "./Charts";
import { QuadrantMatrix } from "./QuadrantMatrix";

interface Props {
  d: Dashboard;
  period: Period;
  onPeriod: (p: Period) => void;
  activityIndex: Map<string, ActivityView>;
  freshIds: Set<string>;
  onUpdate: (id: string, patch: { category?: Category; confirm?: boolean }) => void;
  onDelete: (id: string) => void;
}

export function MetricsPanel({ d, period, onPeriod, activityIndex, freshIds, onUpdate, onDelete }: Props) {
  const [hidden, setHidden] = useState<Set<TrackedCategory>>(new Set());
  const [selCat, setSelCat] = useState<TrackedCategory | null>(null);
  const [selAct, setSelAct] = useState<string | null>(null);

  const toggle = (c: TrackedCategory) =>
    setHidden((h) => {
      const n = new Set(h);
      n.has(c) ? n.delete(c) : n.add(c);
      return n;
    });

  const selectedActivity = selAct ? activityIndex.get(selAct) : undefined;
  const selectedCategory = selCat ? d.categories.find((c) => c.category === selCat) : undefined;
  const pending = d.pending;

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-ink-3">{d.today_label}</p>
          <h1 className="mt-1 font-serif text-[34px] leading-none tracking-tight sm:text-[40px]">{d.greeting}</h1>
        </div>
        <div className="flex items-center gap-5">
          <div className="text-right">
            <p className="text-[11px] font-medium tracking-[0.1em] text-ink-3 uppercase">Overall momentum</p>
            <p className="tabular font-serif text-[34px] leading-none">
              {d.overall_momentum}
              <span className="text-[16px] text-ink-3">/100</span>
            </p>
          </div>
          <div className="flex rounded-full bg-surface-2 p-1 text-[12.5px] font-medium">
            {(["week", "month"] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => onPeriod(p)}
                className={`rounded-full px-3.5 py-1.5 transition-all ${period === p ? "bg-surface text-ink shadow-soft" : "text-ink-3 hover:text-ink-2"}`}
              >
                {p === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Legend + filters */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        {d.categories.map((c) => {
          const off = hidden.has(c.category);
          return (
            <button
              key={c.category}
              onClick={() => toggle(c.category)}
              aria-pressed={!off}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] transition ${off ? "border-line text-ink-3" : "border-transparent text-ink"}`}
              style={{ background: off ? "transparent" : tint(CATEGORY_COLOR[c.category], 10) }}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: off ? "var(--ink-3)" : CATEGORY_COLOR[c.category] }} />
              {c.label}
              <span className="tabular text-ink-3">{c.activity_count}</span>
            </button>
          );
        })}
        <span className="ml-auto flex items-center gap-3 text-[11.5px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-ink-2" /> counted
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-ink-3" /> needs confirmation
          </span>
        </span>
      </div>

      {/* Matrix + detail */}
      <section className="mt-10 grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <QuadrantMatrix
          categories={d.categories}
          points={d.points}
          overall={d.overall_momentum}
          hidden={hidden}
          selectedCategory={selCat}
          selectedActivity={selAct}
          freshIds={freshIds}
          onSelectCategory={(c) => {
            setSelCat((cur) => (cur === c ? null : c));
            setSelAct(null);
          }}
          onSelectActivity={(id) => {
            setSelAct((cur) => (cur === id ? null : id));
            setSelCat(null);
          }}
          onMove={(id, to) => {
            const a = activityIndex.get(id);
            if (a && a.category !== to) onUpdate(id, { category: to });
          }}
        />

        <aside className="xl:pt-2">
          {selectedActivity ? (
            <DetailShell title="Activity" onClose={() => setSelAct(null)}>
              <ActivityRow a={selectedActivity} onUpdate={onUpdate} onDelete={(id) => { setSelAct(null); onDelete(id); }} compact />
              <dl className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
                <Stat k="Impact" v={`${selectedActivity.impact_score_pct}%`} />
                <Stat k="AI confidence" v={`${selectedActivity.confidence_pct}%`} />
              </dl>
              <p className="mt-4 text-[12px] leading-relaxed text-ink-3">{selectedActivity.reason}</p>
              <p className="mt-3 text-[11.5px] text-ink-3">Tip: drag a marker onto another quadrant to recategorise it.</p>
            </DetailShell>
          ) : selectedCategory ? (
            <DetailShell title={`${selectedCategory.quadrant} · ${selectedCategory.label}`} color={CATEGORY_COLOR[selectedCategory.category]} onClose={() => setSelCat(null)}>
              <p className="text-[12.5px] text-ink-2">{selectedCategory.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
                <Stat k="Momentum" v={String(selectedCategory.momentum_score)} />
                <Stat k="Goal" v={`${selectedCategory.goal_completion_pct}%`} />
                <Stat k="Consistency" v={`${selectedCategory.consistency_pct}%`} />
                <Stat k="Activities" v={String(selectedCategory.activity_count)} />
              </dl>
              <p className="tabular mt-3 text-[12px] text-ink-3">{selectedCategory.progress_label}</p>
              <div className="mt-4 flex flex-col gap-2">
                {selectedCategory.recent.length ? (
                  selectedCategory.recent.map((a) => <ActivityRow key={a.id} a={a} onUpdate={onUpdate} onDelete={onDelete} compact />)
                ) : (
                  <p className="text-[12.5px] text-ink-3">Nothing logged here in this period yet.</p>
                )}
              </div>
            </DetailShell>
          ) : pending.length ? (
            <DetailShell title={`Needs your confirmation · ${pending.length}`}>
              <div className="flex flex-col gap-2">
                {pending.map((a) => (
                  <ActivityRow key={a.id} a={a} onUpdate={onUpdate} onDelete={onDelete} compact />
                ))}
              </div>
            </DetailShell>
          ) : (
            <div className="rounded-2xl border border-dashed border-line p-5 text-[12.5px] leading-relaxed text-ink-3">
              <p className="font-medium text-ink-2">Reading the matrix</p>
              <p className="mt-2">Each dot is one activity. The further it sits from the centre, the bigger its share of a day&apos;s target (sideways) and the more consistent you&apos;ve been in that area (up/down).</p>
              <p className="mt-2">The tinted arc in each quadrant grows with that area&apos;s momentum. Click a quadrant or a dot for details.</p>
            </div>
          )}
        </aside>
      </section>

      {/* Category strip */}
      <section className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-2 lg:grid-cols-4">
        {d.categories.map((c) => {
          const color = CATEGORY_COLOR[c.category];
          return (
            <button
              key={c.category}
              onClick={() => { setSelCat(c.category); setSelAct(null); }}
              className="bg-surface p-5 text-left transition hover:bg-[color-mix(in_oklab,var(--surface)_92%,var(--ink))]"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[12.5px] font-medium">
                  <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                  {c.label}
                </span>
                <span className="text-[11px] text-ink-3">{c.quadrant}</span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <span className="tabular font-serif text-[36px] leading-none">{c.momentum_score}</span>
                <div className="w-[55%]">
                  <Sparkline points={c.trend} color={color} />
                </div>
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${c.goal_completion_pct}%`, background: color }} />
              </div>
              <div className="tabular mt-2 flex justify-between text-[11.5px] text-ink-3">
                <span>{c.progress_label}</span>
                <span className="text-ink-2">{c.goal_completion_pct}%</span>
              </div>
              <p className="tabular mt-1 text-[11.5px] text-ink-3">
                {c.consistency_pct}% consistent · {c.activity_count} {c.activity_count === 1 ? "activity" : "activities"}
                {c.pending_count ? ` · ${c.pending_count} pending` : ""}
              </p>
            </button>
          );
        })}
      </section>

      {/* Trend + rules */}
      <section className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-2xl bg-surface p-5 shadow-soft">
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="text-[13px] font-medium">Momentum trend</h3>
            <span className="text-[11.5px] text-ink-3">{d.period_label} · rolling 7-day score</span>
          </div>
          <TrendChart points={d.overall_trend} />
        </div>
        <div className="rounded-2xl border border-line p-5">
          <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
            <Info size={13} className="text-ink-3" /> How scores are calculated
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-[12px] leading-relaxed text-ink-2">
            {d.rules.text.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-[11.5px] text-ink-3">Gemini only labels activities. It never sets a score.</p>
        </div>
      </section>
    </div>
  );
}

function DetailShell({ title, color, onClose, children }: { title: string; color?: string; onClose?: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface p-5 shadow-soft animate-rise">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold tracking-[0.08em] uppercase" style={{ color: color ?? "var(--ink-2)" }}>
          {title}
        </h3>
        {onClose && (
          <button onClick={onClose} className="text-ink-3 hover:text-ink" aria-label="Close">
            <X size={14} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2">
      <dt className="text-[10.5px] tracking-[0.06em] text-ink-3 uppercase">{k}</dt>
      <dd className="tabular mt-0.5 text-[15px] font-medium text-ink">{v}</dd>
    </div>
  );
}
