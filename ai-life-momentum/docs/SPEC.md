# AI Life Momentum – Flow Spec

This spec explains **how a sentence you type or speak becomes a dot on the quadrant chart**. It's written for someone new to LangChain and LangGraph, and it describes the code that is actually in this repo.

The original brief is in [../PROMPT.md](../PROMPT.md). Where the two differ, this spec wins (see §0).

Suggested reading order: §1 big picture → §2 the two libraries → §3 one request end to end → §4 the graph, node by node → §5 the numbers.

---

## 0. Decisions that override the original brief

| Brief said | This version does | Why |
|---|---|---|
| localStorage in the browser | **Static memory in Python** (`app/memory.py`) | One place owns all data; the UI holds none. |
| Frontend calculates totals | **All calculation in Python** (`app/scoring.py`) | The UI only renders what the API returns. |
| Demo mode without a key | **No mock data, no demo mode.** Without `GOOGLE_API_KEY`, AI endpoints return 503. | Every result shown is a real Gemini result. |
| Dashboard with sidebar | **Chat-style screen**: chat + composer (text + mic) on the left, metrics on the right. On mobile these are two tabs. | Requested UI. |
| Stateless backend | Stateful: memory lives in the process. | It replaces the database. |

**What static memory means in practice**
- Data survives page reloads, new browser tabs and other devices that use the same backend.
- Data is **lost when the Python process restarts**. That includes `--reload` restarting after a code change.
- Run **one** process. With `--workers 4`, each worker would have its own separate memory.

---

## 1. The big picture

The main rule: **Gemini only labels activities. Plain Python does all the math.**

```mermaid
flowchart LR
    subgraph Browser["Browser (Next.js) – renders only"]
        Chat[Chat + composer<br/>text / mic]
        Metrics[Quadrant matrix<br/>+ metrics]
    end
    subgraph API["Python process (FastAPI)"]
        Routes[REST routes<br/>app/main.py]
        Graph[LangGraph workflow<br/>app/graph/]
        Chain[LangChain chain<br/>app/ai/classifier.py]
        Mem[(Static memory<br/>app/memory.py)]
        Score[Scoring rules<br/>app/scoring.py]
    end
    Gemini[(Google Gemini)]

    Chat -- "text" --> Routes --> Graph
    Graph --> Chain --> Gemini
    Graph <--> Mem
    Graph --> Score
    Chat -- "audio" --> Routes -- "google-genai SDK" --> Gemini
    Routes -- "messages + dashboard JSON" --> Chat & Metrics
```

| Part | Knows | Never does |
|---|---|---|
| Browser | Only the last JSON it got back | Calculations, storage, Gemini calls |
| FastAPI + LangGraph | All activities, chat history and goals (in memory) | Ask Gemini for a score |
| Gemini | The prompt, the message, the last 10 activity labels | Compute or see scores and goals |

---

## 2. LangChain vs LangGraph in this app

Think of a kitchen.

- **LangChain is one recipe step**: "take this prompt, send it to Gemini, give me back a typed Python object." It's a pipe: `prompt | model | parser`.
- **LangGraph is the head chef's plan**: a list of steps (**nodes**) that share one clipboard (**state**), with arrows (**edges**) saying what runs next, including "if X go here, else go there" (**conditional edges**).

In this app there is exactly **one LangChain chain**, and it runs inside **one node** of the graph. The other six nodes are plain Python.

### 2.1 The LangChain piece – `app/ai/classifier.py`

```python
llm = ChatGoogleGenerativeAI(model=config.GEMINI_MODEL, api_key=config.GOOGLE_API_KEY, temperature=0)

prompt = ChatPromptTemplate.from_messages([
    ("system", load_prompt("classify_activities")),   # Markdown file, see §7
    ("human", "{user_input}"),
])

# with_structured_output sends the ClassificationResult schema to Gemini and
# turns the reply into a validated Pydantic object (or raises).
classify_chain = prompt | llm.with_structured_output(ClassificationResult)

classify_chain.invoke({"user_input": "...", "today": "2026-12-11", "recent_activities": "..."})
```

| Piece | Calling Gemini's REST API by hand | With LangChain |
|---|---|---|
| `ChatGoogleGenerativeAI` | You build the HTTP calls, auth and retries yourself | One object; change model with an env var |
| `ChatPromptTemplate` | f-strings scattered through the code | Named `{placeholders}`; the prompt text lives in its own file |
| `with_structured_output` | Ask for JSON, `json.loads`, then check every field by hand | Returns a checked `ClassificationResult` or raises an error |

Transcription (`app/ai/transcriber.py`) is a single call with no template or schema, so it uses the official `google-genai` SDK directly: `client.models.generate_content(model, [Part.from_bytes(audio), prompt])`.

### 2.2 The LangGraph piece – `app/graph/workflow.py`

```python
g = StateGraph(ActivityState)
g.add_node("load_memory", nodes.load_memory)
g.add_node("validate_input", nodes.validate_input)
g.add_node("classify_activities", nodes.classify_activities)
g.add_node("check_confidence", nodes.check_confidence)
g.add_node("save_to_memory", nodes.save_to_memory)
g.add_node("calculate_progress", nodes.calculate_progress)
g.add_node("build_response", nodes.build_response)

g.add_edge(START, "load_memory")
g.add_edge("load_memory", "validate_input")
g.add_conditional_edges("validate_input", route_after_validation,
                        {"ok": "classify_activities", "stop": "build_response"})
g.add_conditional_edges("classify_activities", route_after_classification,
                        {"ok": "check_confidence", "stop": "build_response"})
g.add_edge("check_confidence", "save_to_memory")
g.add_edge("save_to_memory", "calculate_progress")
g.add_edge("calculate_progress", "build_response")
g.add_edge("build_response", END)
workflow = g.compile()

workflow.invoke({"raw_text": text, "input_mode": "text", "period": "week", "now": now})
```

- **Node**: an ordinary function `def node(state) -> dict`. It returns **only the keys it changed**, and LangGraph merges them into the state.
- **Edge**: "after this node, run that one."
- **Conditional edge**: a tiny router function (`route_after_validation`) reads the state and returns a label (`"ok"` / `"stop"`). The dict maps each label to the next node.
- **State**: a fresh one is created for every request. Long-lived data lives in `memory`, not in the state.
- **Why use a graph for 7 steps?** Each step can be tested on its own. The error path is drawn explicitly instead of hidden in nested `try/except`. The logs (and LangSmith, if enabled) show every step. Adding a step later is one node plus one edge.

---

## 3. One request, end to end

### 3.1 Text

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Browser
    participant A as FastAPI
    participant G as LangGraph
    participant M as Gemini
    participant S as Static memory

    UI->>A: GET /api/state (on page load)
    A->>S: read messages, activities, goals
    A-->>UI: chat history + dashboard (old data)
    U->>UI: "30 min LangGraph, saved 2000 rupees, went to the park"
    UI->>A: POST /api/activities/text {text, input_mode, period}
    A->>G: run()
    G->>S: load_memory (goals + history)
    G->>M: classify_activities (LangChain chain)
    M-->>G: ClassificationResult
    G->>G: check_confidence ("went to the park" → flagged)
    G->>S: save_to_memory
    G->>G: calculate_progress (from ALL activities)
    G->>S: build_response (store both chat bubbles)
    A-->>UI: {user_message, assistant_message, dashboard}
    UI->>U: renders bubbles + metrics, new dots pop in
    U->>UI: picks "Health" for the park
    UI->>A: PATCH /api/activities/{id} {category}
    A-->>UI: fresh state → metrics re-render
```

### 3.2 Voice

Voice is just another way to produce text. After transcription the flow is **exactly** §3.1, with `input_mode: "voice"`.

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Browser
    participant A as FastAPI
    participant M as Gemini
    U->>UI: tap mic (browser asks permission)
    UI->>UI: MediaRecorder records audio/webm (Chrome), ogg (Firefox) or mp4 (Safari)
    U->>UI: tap stop
    UI->>A: POST /api/activities/voice/transcribe (multipart "audio")
    A->>M: audio bytes + transcribe_audio prompt
    M-->>A: plain text
    A-->>UI: {transcript}
    UI->>U: transcript placed in the input box to edit
    U->>UI: send → §3.1
```

Handled voice errors: microphone permission denied, no microphone found, browser without `MediaRecorder`, recordings under 1 KB (422), over 10 MB (413), no speech heard (422), Gemini failure (502), backend unreachable.

---

## 4. The graph, node by node

### 4.1 Shared state – `app/graph/state.py`

```python
class ActivityState(TypedDict, total=False):
    raw_text: str; input_mode: InputMode; period: Period; now: datetime   # from the route
    goals: Goals; history: list[Activity]                                # load_memory
    clean_text: str                                                      # validate_input
    classification: ClassificationResult | None                          # classify_activities
    activities: list[Activity]                                           # check_confidence
    status: "ok" | "empty" | "invalid" | "failed"; error: str | None; warnings: list[str]
    dashboard: Dashboard                                                 # calculate_progress
    user_message: MessageView; assistant_message: MessageView            # build_response
```

`total=False` makes every key optional, so each node fills in only the keys it owns.

### 4.2 Flow

```mermaid
flowchart TD
    S((START)) --> L[load_memory]
    L --> V[validate_input]
    V -->|ok| C[classify_activities<br/><b>Gemini</b>]
    V -->|stop: empty / too long| R[build_response]
    C -->|ok| CC[check_confidence]
    C -->|stop: no activity found / Gemini error| R
    CC --> SV[save_to_memory]
    SV --> P[calculate_progress]
    P --> R
    R --> E((END))
```

### 4.3 Each node

| # | Node | Gemini? | Does |
|---|---|---|---|
| 1 | `load_memory` | No | Reads goals and every saved activity from static memory (the "old data"). |
| 2 | `validate_input` | No | Collapses whitespace. Empty or over 2,000 chars sets `status="invalid"`, and the router skips to node 7. |
| 3 | `classify_activities` | **Yes** | Sends the message and the last 10 activity labels (so "my usual run" makes sense) to the chain. If Gemini finds no activities: `status="empty"`. Any exception: `status="failed"` with a friendly error. Both route to node 7. |
| 4 | `check_confidence` | No | Sets `needs_confirmation` when confidence < 0.70 or category is `UNCATEGORIZED`. Removes a duration if the message has no time word, or an amount if it has no number, and adds a warning. **Never changes a category.** |
| 5 | `save_to_memory` | No | Adds the activities to memory, flagged ones included. Flagged activities don't count toward scores until confirmed. |
| 6 | `calculate_progress` | No | Rebuilds the whole dashboard from **all** activities in memory using `scoring.build_dashboard`. |
| 7 | `build_response` | No | Writes the reply: Gemini's one-line summary, or the error text. Stores the user and assistant messages in memory and returns them formatted for the UI. |

Every node is wrapped in `@logged`, which prints entry, exit, duration and the keys it wrote:

```text
INFO momentum.graph: -> classify_activities
INFO momentum.graph: <- classify_activities 3987ms wrote=['classification'] status=ok
```

### 4.4 State after the example (real run)

Input: *"I spent 30 minutes learning LangGraph, saved 2000 rupees, went to the park in the evening and spent two hours playing with my family."*

```text
load_memory          goals=default, history=[]
validate_input       clean_text="I spent 30 minutes …"
classify_activities  4 activities from Gemini
check_confidence     Learned LangGraph   CAREER_BUILDING 1.00  30 min
                     Saved 2000 rupees   SAVINGS         1.00  ₹2,000
                     Went to the park    UNCATEGORIZED   0.60  → needs_confirmation
                     Played with family  FAMILY_TIME     1.00  2h
save_to_memory       4 activities stored
calculate_progress   Career 12, Savings 23, Health 0, Family 18 → overall 13
build_response       "You learned LangGraph, saved 2000 rupees, went to the park, and spent
                      two hours playing with your family. 1 of them needs your confirmation…"
```

After the user picks **Health** for the park, `PATCH` recalculates everything: Health 6 and overall 15.

---

## 5. The numbers – `app/scoring.py`

All the formulas are in one file, with tests in `tests/test_scoring.py`. Weights and thresholds are in `app/config.py` and shown on the dashboard under "How scores are calculated".

### 5.1 Per activity

| Category | Measured in | `impact_score` (0–1) |
|---|---|---|
| Savings | amount | `min(amount ÷ (weekly savings goal ÷ 7), 1)` |
| Career / Health / Family | minutes | `min(minutes ÷ (weekly minutes goal ÷ 7), 1)` |

- If the user gave no number, impact is 0.5. The activity still counts for consistency but adds 0 to the goal.
- `NEGATIVE` impact (e.g. impulse spending) scores 0 and adds nothing.
- Flagged (unconfirmed) and `UNCATEGORIZED` activities count toward nothing.

Default goals (`Goals` in `schemas.py`): ₹7,000/week saved, 300 min career, 210 min health, 600 min family.

### 5.2 Per category, for the selected period (week = 7 days, month = 30)

```text
activity_count     = activities in the period (including pending)
goal_completion %  = min(sum of minutes or money ÷ period target, 1) × 100
consistency %      = days with ≥1 counted activity ÷ days in period × 100
momentum           = round(100 × (0.6 × goal_completion + 0.4 × consistency))
overall momentum   = average of the 4 category momentums
trend              = momentum on each day of the period, using the 7 days ending that day
```

### 5.3 Where a dot goes on the matrix

Classification decides **which quadrant**. These rules decide **where inside it**.

```text
              ↑ more consistent
   Q1 CAREER BUILDING  │  Q2 SAVINGS
        (green)        │    (blue)
 ← impact ─────────── hub ─────────── impact →
   Q3 HEALTHY LIFE     │  Q4 FAMILY TIME
       (violet)        │    (amber)
              ↓ more consistent
```

The centre means "small and occasional". **Stronger points sit further out.**

```text
dx = 0.08 + 0.84 × impact_score          (distance from centre, sideways, 0..1 of half-width)
dy = 0.08 + 0.84 × consistency_7_days    (distance from centre, up/down)
+ a small fixed offset from the activity id so equal dots don't overlap
x = 0.5 ± dx/2,  y = 0.5 ± dy/2          (sign chosen by quadrant)
```

The API returns `x` and `y` between 0 and 1, and the UI places the dot at `left: x×100%`, `top: y×100%`. Each quadrant also has a tinted arc whose radius grows with that category's momentum.

**Drag and drop**: dropping a dot on another quadrant calls `PATCH /api/activities/{id}` with the new category. The backend recalculates, and the dot animates to its new position.

---

## 6. API contract – `app/main.py`

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | – | `{status, gemini_configured, model}` |
| GET | `/api/state?period=week` | – | `{gemini_configured, model, messages[], dashboard}`: everything the UI needs on load |
| GET | `/api/dashboard?period=month` | – | `dashboard` only |
| POST | `/api/activities/text` | `{text, input_mode, period}` | `{user_message, assistant_message, dashboard}` |
| POST | `/api/activities/voice/transcribe` | multipart `audio` | `{transcript}` |
| PATCH | `/api/activities/{id}` | `{category?, confirm?, period}` | full state |
| DELETE | `/api/activities/{id}?period=week` | – | full state |
| PUT | `/api/goals` | goals + `period` | full state |
| POST | `/api/reset` | – | full (empty) state |

Every response is already formatted for display (`"₹2,000"`, `"2h 30m"`, `"Today"`, `"Good afternoon"`), so the UI never formats or computes anything. The full shapes are the `*View`, `Dashboard` and `*Response` models in `app/schemas.py`, mirrored in `frontend/lib/types.ts`.

Errors use FastAPI's `{"detail": "..."}` with 404, 413, 422, 502 (Gemini failed) or 503 (no key).

---

## 7. Where the prompts live

One Markdown file per AI task, so you can read and tune them without touching Python:

| File | Used by | Placeholders |
|---|---|---|
| [backend/app/prompts/classify_activities.md](../backend/app/prompts/classify_activities.md) | `classify_chain` system message | `{today}`, `{recent_activities}` |
| [backend/app/prompts/transcribe_audio.md](../backend/app/prompts/transcribe_audio.md) | `transcribe()` | none |

They are loaded by `load_prompt(name)` in `app/prompts/__init__.py`. When editing:
- `ChatPromptTemplate` treats `{word}` as a variable, so a literal brace must be written `{{` or `}}`.
- Don't describe the JSON format in the prompt: `with_structured_output` already sends the schema, and the `Field(description=...)` texts in `schemas.py` act as per-field instructions.
- Re-run `pytest` afterwards. The live tests check splitting, no invented numbers and empty input.

---

## 8. Frontend – renders only

| File | Role |
|---|---|
| `app/page.tsx` | Holds UI state only: what's loading, which tab, which dot is selected. Calls the API and stores the JSON it returns. |
| `components/Composer.tsx` | ChatGPT-style input: auto-growing textarea, mic button, send button, recording waveform, "Transcribing…" state. |
| `lib/useRecorder.ts` | `MediaRecorder` wrapper: permissions, start/stop, picking a format the browser supports. |
| `components/ChatMessages.tsx` | Chat bubbles. Each assistant bubble lists its activities with confirm/recategorise/delete actions. |
| `components/QuadrantMatrix.tsx` | 2×2 matrix with axes, momentum arcs, dots at the API's `x`/`y`, tooltips, click and drag. |
| `components/MetricsPanel.tsx` | Header, category filters/legend, detail panel, category strip with sparklines, trend chart, rules. |
| `lib/api.ts` / `lib/types.ts` | HTTP client and response types. |

Light and dark themes follow the operating system. Desktop shows chat and metrics side by side; under 1024 px they become two tabs.

---

## 9. Folder layout

```text
ai-life-momentum/
├── PROMPT.md                 original brief
├── README.md                 setup + run
├── docs/SPEC.md              this file
├── backend/
│   ├── requirements.txt  .env.example  pytest.ini
│   ├── app/
│   │   ├── main.py           FastAPI routes
│   │   ├── config.py         env + business constants
│   │   ├── schemas.py        Pydantic models
│   │   ├── memory.py         static in-process store
│   │   ├── scoring.py        every number and label
│   │   ├── prompts/          *.md prompt files + loader
│   │   ├── ai/               classifier.py (LangChain), transcriber.py (google-genai)
│   │   └── graph/            state.py, nodes.py, workflow.py
│   └── tests/                test_scoring.py, test_graph_live.py
└── frontend/
    ├── app/  components/  lib/
    └── .env.example          NEXT_PUBLIC_API_URL
```

---

## 10. Deployment

- **Frontend → Vercel.** Set the project root to `ai-life-momentum/frontend` and set one env var, `NEXT_PUBLIC_API_URL=https://<your-api-host>`. It is a public URL, not a secret.
- **Backend → a long-running single Python process** (Render, Railway, Fly.io, a VM). Start it with `uvicorn app.main:app --host 0.0.0.0 --port $PORT` and **no `--workers`**. Env: `GOOGLE_API_KEY`, `GEMINI_MODEL`, `CORS_ORIGINS=https://<your-app>.vercel.app`, `APP_TIMEZONE`.
- **Don't run the backend as Vercel serverless functions.** Each invocation can land on a fresh instance, so static memory would be empty or different on every request. That contradicts the "pick up old data" requirement. If you need that, it's the point to add a real database behind `MemoryStore`.

---

## 11. Glossary

| Term | In one line |
|---|---|
| Chain | `prompt \| model \| parser`: data flows through once, left to right. |
| Structured output | The model must answer in a schema; you get a validated object back. |
| Prompt template | Text with `{placeholders}` filled in at call time. |
| Graph | Steps (nodes) joined by arrows (edges), run by LangGraph. |
| State | The dict each node reads and partly updates. It lives for one request. |
| Static memory | A Python object that lives as long as the server process. It stands in for a database here. |
| Conditional edge | A router function that picks the next node by looking at the state. |
| `compile()` | Turns the graph definition into something you can `.invoke()`. |
| Impact score | 0–1: how much of a day's target one activity covered. Calculated by code, not AI. |
| Momentum | 0–100 per category: 60% goal completion + 40% consistency. Calculated by code, not AI. |
