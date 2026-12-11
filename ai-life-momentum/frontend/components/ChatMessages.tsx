"use client";
import { AlertCircle, ArrowRight, Check, Mic, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { CATEGORY_COLOR, CATEGORY_SHORT, TRACKED, tint } from "@/lib/categories";
import type { ActivityView, Category, MessageView } from "@/lib/types";

interface Props {
  messages: MessageView[];
  pending: string | null;
  onUpdate: (id: string, patch: { category?: Category; confirm?: boolean }) => void;
  onDelete: (id: string) => void;
  onShowMetrics?: () => void;
  onSuggest: (text: string) => void;
  greeting?: string;
}

const SUGGESTIONS = [
  "Spent 45 minutes on a Python course and walked 5 km",
  "Saved ₹1,500 by cooking at home and had dinner with my parents",
  "Read two chapters of a design book, then 30 minutes of yoga",
];

export function ChatMessages({ messages, pending, onUpdate, onDelete, onShowMetrics, onSuggest, greeting }: Props) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);

  if (!messages.length && !pending) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center animate-rise">
        <p className="text-[13px] font-medium text-ink-3">{greeting ?? "Hello"}</p>
        <h2 className="mt-2 font-serif text-[40px] leading-[1.05] tracking-tight text-ink">
          What did you
          <br />
          <em>accomplish</em> today?
        </h2>
        <p className="mt-4 max-w-[300px] text-sm leading-relaxed text-ink-2">
          Type or speak it naturally. Several things at once is fine — each one lands in its quadrant.
        </p>
        <div className="mt-8 flex w-full max-w-[360px] flex-col gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSuggest(s)}
              className="rounded-xl border border-line px-4 py-2.5 text-left text-[13px] text-ink-2 transition hover:border-[var(--line-strong)]/20 hover:bg-surface hover:text-ink"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 py-6 sm:px-6">
      {messages.map((m) =>
        m.role === "user" ? (
          <div key={m.id} className="flex flex-col items-end animate-rise">
            <div className="max-w-[85%] rounded-[18px] rounded-br-md bg-ink px-4 py-2.5 text-[14.5px] leading-6 text-bg">
              {m.text}
            </div>
            <span className="mt-1 flex items-center gap-1 text-[11px] text-ink-3">
              {m.input_mode === "voice" && <Mic size={10} />} {m.time_label}
            </span>
          </div>
        ) : (
          <AssistantMessage key={m.id} m={m} onUpdate={onUpdate} onDelete={onDelete} onShowMetrics={onShowMetrics} />
        ),
      )}
      {pending && (
        <>
          <div className="flex justify-end animate-rise">
            <div className="max-w-[85%] rounded-[18px] rounded-br-md bg-ink/85 px-4 py-2.5 text-[14.5px] leading-6 text-bg">{pending}</div>
          </div>
          <div className="flex items-center gap-3 animate-rise">
            <Orb />
            <span className="text-shimmer text-sm font-medium">Reading your day with Gemini…</span>
          </div>
        </>
      )}
      <div ref={end} />
    </div>
  );
}

function Orb() {
  return (
    <span
      className="h-6 w-6 shrink-0 rounded-full"
      style={{
        background: `conic-gradient(from 0deg, var(--career), var(--savings), var(--health), var(--family), var(--career))`,
        animation: "spin 2.4s linear infinite",
        maskImage: "radial-gradient(circle, transparent 38%, #000 40%)",
      }}
    />
  );
}

function AssistantMessage({
  m,
  onUpdate,
  onDelete,
  onShowMetrics,
}: {
  m: MessageView;
  onUpdate: Props["onUpdate"];
  onDelete: Props["onDelete"];
  onShowMetrics?: () => void;
}) {
  const failed = m.status === "failed" || m.status === "invalid";
  return (
    <div className="flex gap-3 animate-rise">
      <span
        className="mt-0.5 h-6 w-6 shrink-0 rounded-full"
        style={{
          background: failed
            ? "var(--surface-2)"
            : `conic-gradient(var(--career) 0 25%, var(--savings) 0 50%, var(--family) 0 75%, var(--health) 0)`,
          maskImage: "radial-gradient(circle, transparent 38%, #000 40%)",
        }}
      />
      <div className="min-w-0 flex-1">
        <p className={`text-[14.5px] leading-6 ${failed ? "text-danger" : "text-ink"}`}>
          {failed && <AlertCircle size={14} className="mr-1.5 inline -translate-y-px" />}
          {m.text}
        </p>
        {!!m.activities.length && (
          <div className="mt-3 flex flex-col gap-2">
            {m.activities.map((a) => (
              <ActivityRow key={a.id} a={a} onUpdate={onUpdate} onDelete={onDelete} />
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center gap-3 text-[11px] text-ink-3">
          <span>{m.time_label}</span>
          {!!m.activities.length && onShowMetrics && (
            <button onClick={onShowMetrics} className="flex items-center gap-1 font-medium text-ink-2 hover:text-ink lg:hidden">
              See metrics <ArrowRight size={11} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ActivityRow({
  a,
  onUpdate,
  onDelete,
  compact,
}: {
  a: ActivityView;
  onUpdate: Props["onUpdate"];
  onDelete: Props["onDelete"];
  compact?: boolean;
}) {
  const color = CATEGORY_COLOR[a.category];
  return (
    <div
      className="group rounded-xl border px-3.5 py-2.5 transition-colors"
      style={{
        borderColor: a.needs_confirmation ? tint("var(--family)", 45) : "var(--line)",
        background: a.needs_confirmation ? tint("var(--family)", 6) : "var(--surface)",
      }}
    >
      <div className="flex items-center gap-2.5">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{a.description}</span>
        {a.metric_label && <span className="tabular shrink-0 text-[13px] text-ink-2">{a.metric_label}</span>}
        <button
          onClick={() => onDelete(a.id)}
          className="shrink-0 text-ink-3 opacity-0 transition hover:text-danger group-hover:opacity-100 focus:opacity-100"
          aria-label={`Delete ${a.description}`}
        >
          <Trash2 size={13} />
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 pl-[18px] text-[11.5px] text-ink-3">
        <span style={{ color }} className="font-medium">
          {a.category_label}
        </span>
        <span>·</span>
        <span className="tabular">{a.confidence_pct}% sure</span>
        {compact && (
          <>
            <span>·</span>
            <span>{a.day_label}</span>
          </>
        )}
        {!compact && !a.needs_confirmation && (
          <>
            <span>·</span>
            <span className="truncate">{a.reason}</span>
          </>
        )}
      </div>
      {a.warnings.map((w) => (
        <p key={w} className="mt-1 pl-[18px] text-[11.5px] text-ink-3">
          ⓘ {w}
        </p>
      ))}
      {a.needs_confirmation && (
        <div className="mt-2.5 pl-[18px]">
          <p className="text-[12px] text-ink-2">{a.reason} Where does this belong?</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {a.category !== "UNCATEGORIZED" && (
              <button
                onClick={() => onUpdate(a.id, { confirm: true })}
                className="flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[11.5px] font-medium text-bg"
              >
                <Check size={11} /> Keep {a.category_label}
              </button>
            )}
            {TRACKED.filter((c) => c !== a.category).map((c) => (
              <button
                key={c}
                onClick={() => onUpdate(a.id, { category: c })}
                className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] text-ink-2 transition hover:text-ink"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: CATEGORY_COLOR[c] }} />
                {CATEGORY_SHORT[c]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
