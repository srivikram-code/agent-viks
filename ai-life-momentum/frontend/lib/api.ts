// Thin HTTP client for the FastAPI backend. No business logic lives here.
import type { Category, InputMode, Period, StateResponse, TurnResponse } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(`Can't reach the API at ${API_URL}. Is the backend running?`);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status}).`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {}
    throw new ApiError(detail);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  state: (period: Period) => request<StateResponse>(`/api/state?period=${period}`),

  submit: (text: string, input_mode: InputMode, period: Period) =>
    request<TurnResponse>("/api/activities/text", json("POST", { text, input_mode, period })),

  transcribe: (audio: Blob) => {
    const form = new FormData();
    const ext = audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "m4a" : "webm";
    form.append("audio", audio, `recording.${ext}`);
    return request<{ transcript: string }>("/api/activities/voice/transcribe", { method: "POST", body: form });
  },

  updateActivity: (id: string, patch: { category?: Category; confirm?: boolean }, period: Period) =>
    request<StateResponse>(`/api/activities/${id}`, json("PATCH", { ...patch, period })),

  deleteActivity: (id: string, period: Period) =>
    request<StateResponse>(`/api/activities/${id}?period=${period}`, { method: "DELETE" }),

  reset: (period: Period) => request<StateResponse>(`/api/reset?period=${period}`, { method: "POST" }),
};
