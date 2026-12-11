# AI Life Momentum

Tell it what you did today, by typing or speaking. Gemini splits your message into activities and labels each one Career Building, Savings, Healthy Life or Family Time. Python rules then score them and place each activity on a four-quadrant chart.

- **Real AI only.** There's no mock or demo data; every classification comes from Gemini.
- **All logic lives in Python.** The Next.js UI only renders what the API returns.
- **No database.** Data lives in the backend's static (in-process) memory. Reloading the page brings it back; restarting the API clears it.

How it works, step by step, for LangChain/LangGraph beginners: **[docs/SPEC.md](docs/SPEC.md)**.
The prompts sent to Gemini: [backend/app/prompts/](backend/app/prompts/).

## Run locally (Windows)

You need Python 3.11+ (tested on 3.14), Node 20+ (tested on 26) and a Gemini API key from <https://aistudio.google.com/apikey>.

**1. Backend** (terminal 1)

```powershell
cd ai-life-momentum\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then put your key in GOOGLE_API_KEY
uvicorn app.main:app --reload --port 8000
```

Check it at <http://localhost:8000/api/health>. It should show `"gemini_configured": true`. The interactive API docs are at <http://localhost:8000/docs>.

**2. Frontend** (terminal 2)

```powershell
cd ai-life-momentum\frontend
npm install
copy .env.example .env.local
npm run dev
```

Open <http://localhost:3000>.

> `--reload` restarts the API when you edit Python files, and a restart clears memory. Leave it off if you want data to stay put while you work on the backend.

## Tests

```powershell
cd ai-life-momentum\backend
pytest
```

- `test_scoring.py` checks the scoring rules. These tests run offline.
- `test_graph_live.py` runs the real graph against Gemini. It is skipped when no key is set.

## What was verified

| Check | Result |
|---|---|
| Backend starts; `/api/health` reports the configured model | ✅ |
| Text → LangGraph → Gemini: 3–4 activities split correctly, numbers kept, ambiguous one flagged | ✅ |
| "Hello, how are you" routes to `empty`; blank input never calls Gemini | ✅ |
| Reloading the page restores chat + metrics from static memory | ✅ |
| Confirming a flagged activity recalculates momentum | ✅ |
| Transcription of real speech (WAV, and Chrome's `audio/webm;codecs=opus` from `MediaRecorder`) | ✅ |
| Empty audio rejected with a clear message | ✅ |
| `npm run build`; desktop and 390 px mobile layout; light/dark | ✅ |
| Live microphone permission prompt | ⚠️ Not automatable here; recording was tested by feeding speech into a real `MediaRecorder` |
| Vercel deploy | ⚠️ Not deployed; see below |

## Deploy

- **Frontend → Vercel.** Set the root directory to `ai-life-momentum/frontend` and add the env var `NEXT_PUBLIC_API_URL=https://<your-api>`.
- **Backend → a single long-running process** such as Render, Railway, Fly.io or a VM:
  - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
  - Env vars: `GOOGLE_API_KEY`, `GEMINI_MODEL`, `CORS_ORIGINS=https://<your-app>.vercel.app`.
  - Don't use serverless functions or multiple workers: each instance would have its own empty memory.

The Gemini key only ever lives in `backend/.env`, which git ignores.
