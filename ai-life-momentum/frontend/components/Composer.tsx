"use client";
import { ArrowUp, Loader2, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { InputMode } from "@/lib/types";
import { useRecorder } from "@/lib/useRecorder";

interface Props {
  busy: boolean;
  disabled?: boolean;
  onSubmit: (text: string, mode: InputMode) => void;
  prefill?: { text: string; nonce: number } | null;
}

export function Composer({ busy, disabled, onSubmit, prefill }: Props) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<InputMode>("text");
  const [transcribing, setTranscribing] = useState(false);
  const rec = useRecorder();
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (prefill) {
      setText(prefill.text);
      setMode("text");
      area.current?.focus();
    }
  }, [prefill]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const recording = rec.state === "recording" || rec.state === "requesting";
  const canSend = !!text.trim() && !busy && !transcribing && !recording && !disabled;

  const send = () => {
    if (!canSend) return;
    onSubmit(text.trim(), mode);
    setText("");
    setMode("text");
  };

  const toggleMic = async () => {
    if (rec.state === "recording") {
      const blob = await rec.stop();
      if (!blob) return rec.setError("Nothing was recorded. Hold the mic a little longer.");
      setTranscribing(true);
      try {
        const { transcript } = await api.transcribe(blob);
        setText((t) => (t.trim() ? `${t.trim()} ${transcript}` : transcript));
        setMode("voice");
        requestAnimationFrame(() => area.current?.focus());
      } catch (e) {
        rec.setError(e instanceof ApiError ? e.message : "Transcription failed.");
      } finally {
        setTranscribing(false);
      }
    } else {
      rec.start();
    }
  };

  const mm = String(Math.floor(rec.seconds / 60)).padStart(1, "0");
  const ss = String(rec.seconds % 60).padStart(2, "0");

  return (
    <div className="w-full">
      {rec.error && (
        <div className="mb-2 flex items-start justify-between gap-3 rounded-xl bg-[color-mix(in_oklab,var(--danger)_10%,transparent)] px-3.5 py-2.5 text-[13px] text-danger animate-rise">
          <span>{rec.error}</span>
          <button className="text-ink-3 hover:text-ink" onClick={() => rec.setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <div
        className={`group relative rounded-[22px] border bg-surface shadow-float transition-colors ${
          recording ? "border-[color-mix(in_oklab,var(--danger)_40%,transparent)]" : "border-line focus-within:border-[var(--line-strong)]/30"
        }`}
      >
        {mode === "voice" && text && !recording && (
          <div className="px-5 pt-3 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">
            Voice transcript · edit before sending
          </div>
        )}
        {recording ? (
          <div className="flex h-[76px] items-center gap-4 px-5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inset-0 rounded-full bg-danger animate-pulse-ring" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-danger" />
            </span>
            <Waveform />
            <span className="tabular ml-auto text-sm text-ink-2">
              {rec.state === "requesting" ? "Allow microphone…" : `${mm}:${ss}`}
            </span>
          </div>
        ) : transcribing ? (
          <div className="flex h-[76px] items-center px-5 text-[15px]">
            <span className="text-shimmer font-medium">Transcribing with Gemini…</span>
          </div>
        ) : (
          <textarea
            ref={area}
            id="activity-input"
            name="activity"
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={disabled ? "Connect the backend to start…" : "What did you accomplish today?"}
            className="block max-h-[200px] min-h-[76px] w-full resize-none bg-transparent px-5 pt-[18px] pb-14 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-3 disabled:cursor-not-allowed"
            aria-label="Describe what you did today"
          />
        )}

        <div className="absolute right-3 bottom-3 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMic}
            disabled={busy || transcribing || disabled || rec.state === "unsupported"}
            title={rec.state === "unsupported" ? "Recording isn't supported in this browser" : recording ? "Stop recording" : "Speak instead"}
            aria-label={recording ? "Stop recording" : "Start voice input"}
            className={`grid h-9 w-9 place-items-center rounded-full transition-all disabled:opacity-40 ${
              recording ? "bg-danger text-white animate-pulse-ring" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {recording ? <Square size={13} fill="currentColor" /> : transcribing ? <Loader2 size={17} className="animate-spin" /> : <Mic size={18} />}
          </button>
          {!recording && (
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              aria-label="Send"
              className="grid h-9 w-9 place-items-center rounded-full bg-ink text-bg transition-all hover:scale-105 disabled:scale-100 disabled:opacity-20"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={17} strokeWidth={2.25} />}
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 hidden text-center text-[11px] text-ink-3 sm:block">
        Gemini labels your activities · scores are calculated by transparent rules · Enter to send
      </p>
    </div>
  );
}

function Waveform() {
  return (
    <div className="flex h-8 flex-1 items-center gap-[3px] overflow-hidden" aria-hidden>
      {Array.from({ length: 48 }).map((_, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-ink/70"
          style={{
            height: "30%",
            animation: `wave 1.1s ease-in-out ${(i % 12) * 0.08}s infinite alternate`,
          }}
        />
      ))}
      <style>{`@keyframes wave{from{height:18%}to{height:${"90%"}}}`}</style>
    </div>
  );
}
