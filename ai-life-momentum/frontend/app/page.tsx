"use client";
// The page holds UI state only (what's loading, which tab is open). All data and
// metrics come from the backend, which reads them from its static memory.
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChatMessages } from "@/components/ChatMessages";
import { Composer } from "@/components/Composer";
import { MetricsIntro } from "@/components/MetricsIntro";
import { MetricsPanel } from "@/components/MetricsPanel";
import { api, ApiError } from "@/lib/api";
import type { ActivityView, Category, Dashboard, InputMode, MessageView, Period, StateResponse } from "@/lib/types";

export default function Home() {
  const [period, setPeriod] = useState<Period>("week");
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [meta, setMeta] = useState<{ configured: boolean; model: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"chat" | "metrics">("chat");
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);

  const applyState = useCallback((s: StateResponse) => {
    setMessages(s.messages);
    setDashboard(s.dashboard);
    setMeta({ configured: s.gemini_configured, model: s.model });
    setError(null);
  }, []);

  const load = useCallback(
    async (p: Period) => {
      try {
        applyState(await api.state(p));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Couldn't load your data.");
      }
    },
    [applyState],
  );

  useEffect(() => {
    load(period);
  }, [period, load]);

  // While the API is unreachable, keep retrying so the page recovers by itself
  // as soon as the backend is started again (no manual reload needed).
  const offline = !!error && !dashboard;
  useEffect(() => {
    if (!offline) return;
    const id = setInterval(() => load(period), 3000);
    return () => clearInterval(id);
  }, [offline, period, load]);

  const submit = async (text: string, mode: InputMode) => {
    setPending(text);
    setError(null);
    try {
      const turn = await api.submit(text, mode, period);
      setMessages((m) => [...m, turn.user_message, turn.assistant_message]);
      setDashboard(turn.dashboard);
      setFreshIds(new Set(turn.assistant_message.activities.map((a) => a.id)));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
      setPrefill({ text, nonce: Date.now() });
    } finally {
      setPending(null);
    }
  };

  const mutate = async (fn: () => Promise<StateResponse>) => {
    try {
      applyState(await fn());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Update failed.");
    }
  };
  const onUpdate = (id: string, patch: { category?: Category; confirm?: boolean }) => mutate(() => api.updateActivity(id, patch, period));
  const onDelete = (id: string) => mutate(() => api.deleteActivity(id, period));

  const activityIndex = useMemo(() => {
    const m = new Map<string, ActivityView>();
    messages.forEach((msg) => msg.activities.forEach((a) => m.set(a.id, a)));
    return m;
  }, [messages]);

  // Layout (CSS grid):
  //  - under 1024px: top bar / (chat OR metrics) / composer, all three always on screen
  //  - 1024px and up: left column = top bar / chat / composer, right column = metrics
  const leftCol = "lg:col-start-1 lg:border-r lg:border-line";
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden lg:grid-cols-[460px_minmax(0,1fr)] xl:grid-cols-[500px_minmax(0,1fr)]">
      <div className={`row-start-1 border-b border-line lg:border-b-0 ${leftCol}`}>
        <TopBar
          tab={tab}
          setTab={setTab}
          meta={meta}
          onReset={offline ? undefined : () => confirm("Clear all activities and chat from memory?") && mutate(() => api.reset(period))}
        />
      </div>

      {/* Chat */}
      <section className={`scroll-thin row-start-2 min-h-0 overflow-y-auto ${leftCol} ${tab === "chat" ? "" : "hidden lg:block"}`}>
        <ChatMessages
          messages={messages}
          pending={pending}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onShowMetrics={() => setTab("metrics")}
          onSuggest={(t) => {
            setPrefill({ text: t, nonce: Date.now() });
          }}
          greeting={dashboard?.greeting}
        />
      </section>

      {/* Metrics */}
      <main
        className={`scroll-thin row-start-2 min-h-0 overflow-y-auto lg:col-start-2 lg:row-span-3 lg:row-start-1 ${tab === "metrics" ? "" : "hidden lg:block"}`}
      >
        {dashboard && messages.length ? (
          <MetricsPanel
            d={dashboard}
            period={period}
            onPeriod={setPeriod}
            activityIndex={activityIndex}
            freshIds={freshIds}
            onUpdate={onUpdate}
            onDelete={onDelete}
          />
        ) : (
          <MetricsIntro />
        )}
      </main>

      {/* Composer: text input + mic, always visible */}
      <div className={`row-start-3 border-t border-line bg-bg px-4 pt-3 pb-4 sm:px-6 lg:border-t-0 lg:pt-2 ${leftCol}`}>
        {error && (
          <div className="mb-2 rounded-xl bg-[color-mix(in_oklab,var(--danger)_10%,transparent)] px-3.5 py-2.5 text-[13px] text-danger animate-rise">
            {error}
            {offline && (
              <span className="mt-1 block text-ink-3">
                Start it with <code className="rounded bg-surface-2 px-1">uvicorn app.main:app --port 8000</code> in <code>backend/</code>. This page reconnects automatically.
              </span>
            )}
          </div>
        )}
        {meta && !meta.configured && (
          <div className="mb-2 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px] text-ink-2">
            Gemini isn&apos;t configured. Add <code>GOOGLE_API_KEY</code> to <code>backend/.env</code> and restart the API.
          </div>
        )}
        <div className="mx-auto max-w-[640px]">
          <Composer busy={!!pending} disabled={offline || (meta ? !meta.configured : false)} onSubmit={submit} prefill={prefill} />
        </div>
      </div>
    </div>
  );
}

function TopBar({
  tab,
  setTab,
  meta,
  onReset,
}: {
  tab: "chat" | "metrics";
  setTab: (t: "chat" | "metrics") => void;
  meta: { configured: boolean; model: string } | null;
  onReset?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="text-[14px] font-semibold tracking-tight">Life Momentum</span>
      </div>
      <div className="flex items-center gap-2">
        {meta && (
          <span className="hidden items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[11px] text-ink-2 sm:flex" title="Model used for classification and transcription">
            <span className={`h-1.5 w-1.5 rounded-full ${meta.configured ? "bg-career" : "bg-danger"}`} />
            {meta.configured ? meta.model : "Gemini offline"}
          </span>
        )}
        {onReset && (
          <button onClick={onReset} className="hidden h-7 w-7 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink lg:grid" title="Clear memory" aria-label="Clear memory">
            <RotateCcw size={13} />
          </button>
        )}
        <div className="flex rounded-full bg-surface-2 p-0.5 text-[12px] font-medium lg:hidden">
          {(["chat", "metrics"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 capitalize transition ${tab === t ? "bg-surface text-ink shadow-soft" : "text-ink-3"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <rect x="1" y="1" width="9" height="9" rx="2.5" fill="var(--career)" />
      <rect x="12" y="1" width="9" height="9" rx="2.5" fill="var(--savings)" />
      <rect x="1" y="12" width="9" height="9" rx="2.5" fill="var(--health)" />
      <rect x="12" y="12" width="9" height="9" rx="2.5" fill="var(--family)" />
    </svg>
  );
}
