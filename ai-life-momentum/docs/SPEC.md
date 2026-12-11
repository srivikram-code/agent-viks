# AI Life Momentum – Flow Spec

This spec explains **how a sentence you type or speak becomes a dot on the quadrant chart**. It is written for someone new to LangChain and LangGraph. The full product brief is in [../PROMPT.md](../PROMPT.md).

Read in this order: §1 big picture → §2 the two libraries → §3 one request end to end → §4 the graph, node by node → §5 the numbers. The rest is reference.

---

## 1. The big picture

There are three parts and one rule: **the AI only labels activities; plain code does all the math.**

```mermaid
flowchart LR
    subgraph Browser["Browser (Next.js on Vercel)"]
        UI[Dashboard + quadrant chart]
        Composer[Activity composer<br/>text / mic]
        Store[(localStorage<br/>activities, goals, settings)]
        Rules[Scoring rules<br/>lib/scoring.ts]
    end
    subgraph API["Python API (FastAPI)"]
        Routes[/api/activities/text<br/>/api/activities/voice/transcribe/]
        Graph[LangGraph workflow]
        Chain[LangChain chain<br/>prompt + Gemini + schema]
    end
    Gemini[(Google Gemini)]

    Composer -- "text + goals" --> Routes
    Routes --> Graph --> Chain --> Gemini
    Graph -- "structured activities" --> Composer
    Composer -- "save" --> Store
    Store --> Rules --> UI
```

| Part | Knows about | Does NOT know about |
|---|---|---|
| Browser | Every activity ever saved, goals, settings | The Gemini API key |
| FastAPI + LangGraph | Only the one message being processed right now | Past activities (it is stateless) |
| Gemini | The prompt and the message | Goals, scores, history |

Why this split matters:
- **No database.** History lives in the browser's localStorage, so it never leaves that browser and does not sync between devices.
- **The key stays on the server.** The browser never talks to Gemini directly.
- **Scores are trustworthy.** Gemini never produces a score. It returns labels and the numbers the user actually said; TypeScript and Python functions turn those into percentages and coordinates.

---

## 2. LangChain vs LangGraph in this app

Think of it as a kitchen.

- **LangChain is a single recipe step**: "take this prompt, send it to Gemini, give me back a Pydantic object." It is a pipe: `prompt | model | parser`. Input goes in one end, output comes out the other.
- **LangGraph is the head chef's plan**: a set of steps (nodes) that share one clipboard (state), with arrows (edges) saying what runs next, including "if X go here, else go there" (conditional edges).

In this app there is exactly **one LangChain chain** (the classifier), and it is called from **one node** of the graph. Every other node is plain Python.

### 2.1 The LangChain piece

```python
# backend/app/ai/classifier.py
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI

from app.prompts import load_prompt
from app.schemas import ClassificationResult   # Pydantic model, see §6

llm = ChatGoogleGenerativeAI(model=settings.gemini_model, temperature=0)

prompt = ChatPromptTemplate.from_messages([
    ("system", load_prompt("classify_activities")),   # the .md file, see §8
    ("human", "{user_input}"),
])

# with_structured_output tells Gemini to answer in the exact shape of
# ClassificationResult and parses + validates the reply into that object.
classify_chain = prompt | llm.with_structured_output(ClassificationResult)

result: ClassificationResult = classify_chain.invoke(
    {"today": "2026-12-11", "user_input": "I saved 2000 rupees"}
)
```

What each piece gives you over calling the Gemini REST API by hand:

| Piece | Without LangChain | With LangChain |
|---|---|---|
| `ChatGoogleGenerativeAI` | Build HTTP requests, auth headers, retries | One object; swap models with an env var |
| `ChatPromptTemplate` | f-strings scattered in code | Prompt with named `{placeholders}`, kept in its own file |
| `with_structured_output` | Ask for JSON, hope, `json.loads`, hand-check every field | Returns a validated Pydantic object or raises |

### 2.2 The LangGraph piece

```python
# backend/app/graph/workflow.py
from langgraph.graph import StateGraph, START, END

g = StateGraph(ActivityState)                 # the shared clipboard, see §4.1
g.add_node("input_validation", input_validation)
g.add_node("activity_extraction", activity_extraction)
g.add_node("classification", classification)
g.add_node("confidence_validation", confidence_validation)
g.add_node("progress_calculation", progress_calculation)
g.add_node("response_generation", response_generation)

g.add_edge(START, "input_validation")
g.add_conditional_edges("input_validation", route_after_validation,
                        {"ok": "activity_extraction", "stop": "response_generation"})
g.add_conditional_edges("activity_extraction", route_after_extraction,
                        {"ok": "classification", "stop": "response_generation"})
g.add_edge("classification", "confidence_validation")
g.add_edge("confidence_validation", "progress_calculation")
g.add_edge("progress_calculation", "response_generation")
g.add_edge("response_generation", END)

workflow = g.compile()

# One fresh run per HTTP request. Nothing is remembered afterwards.
final_state = workflow.invoke({"raw_text": text, "goals": goals, "today": today})
```

Key ideas, using this code:

- **Node** = a normal Python function `def node(state) -> dict`. It reads from the state and returns *only the keys it changed*. LangGraph merges that dict into the state.
- **Edge** = "after this node, run that node". `add_edge` is unconditional.
- **Conditional edge** = a small router function looks at the state and returns a label (`"ok"` or `"stop"`); the dict maps labels to the next node.
- **State transitions** = the state object grows as it flows through the nodes (see the table in §4.3).
- **Why bother** for six steps? Each step is testable on its own, the error path is explicit instead of nested `try/except`, LangSmith shows every node's input/output, and adding a step later (e.g. "ask a follow-up question") is one node plus one edge.

---

## 3. One request, end to end

### 3.1 Text

```mermaid
sequenceDiagram
    actor U as User
    participant C as Composer (browser)
    participant A as FastAPI
    participant G as LangGraph
    participant M as Gemini
    participant S as localStorage

    U->>C: "30 min LangGraph, saved 2000 rupees, 2h with family"
    C->>A: POST /api/activities/text {text, goals, today}
    A->>G: workflow.invoke(initial state)
    G->>G: input_validation, activity_extraction
    G->>M: classification (LangChain chain)
    M-->>G: ClassificationResult (3 activities)
    G->>G: confidence_validation, progress_calculation, response_generation
    G-->>A: final state
    A-->>C: 200 {mode, activities[], summary, warnings[]}
    C->>U: Review sheet: 3 cards, low-confidence ones highlighted
    U->>C: Confirm (optionally fix a category)
    C->>S: storage.addActivities(...)
    S-->>C: updated list
    C->>U: Markers animate into the quadrants
```

Nothing is saved until the user confirms. That is how "do not silently force uncertain classifications" is honoured.

### 3.2 Voice

Voice is just a different way to get the text. After transcription it is **identical** to §3.1.

```mermaid
sequenceDiagram
    actor U as User
    participant C as Composer
    participant A as FastAPI
    participant M as Gemini

    U->>C: Tap mic (browser asks permission)
    C->>C: MediaRecorder records audio/webm
    U->>C: Tap stop
    C->>A: POST /api/activities/voice/transcribe (multipart audio)
    A->>M: transcribe_audio prompt + audio bytes
    M-->>A: plain text
    A-->>C: {mode, transcript}
    C->>U: Editable transcript
    U->>C: Edit, press Classify
    Note over C,A: Now exactly the text flow (§3.1)
```

Voice error states the composer must show: permission denied, `MediaRecorder` not supported, recording under ~1 s or empty blob, network/HTTP error, empty transcript.

---

## 4. The graph, node by node

### 4.1 Shared state

```python
# backend/app/graph/state.py
from typing import TypedDict, Literal

class ActivityState(TypedDict, total=False):
    # input (set by the API route)
    raw_text: str
    today: str                       # ISO date from the browser
    goals: Goals                     # user's targets, sent by the browser
    # filled in by nodes
    clean_text: str
    segments: list[str]              # rough split of the text
    classification: ClassificationResult | None
    activities: list[ProcessedActivity]
    summary: str
    warnings: list[str]
    error: str | None
    status: Literal["ok", "empty", "invalid", "failed"]
    mode: Literal["gemini", "demo"]
```

`total=False` means every key is optional, so each node only has to fill in what it owns.

### 4.2 Flow

```mermaid
flowchart TD
    S((START)) --> V[input_validation]
    V -->|ok| E[activity_extraction]
    V -->|stop: empty / too long| R[response_generation]
    E -->|ok| C[classification<br/>LLM]
    E -->|stop: nothing to classify| R
    C --> CV[confidence_validation]
    CV --> P[progress_calculation]
    P --> R
    R --> X((END))
    C -. Gemini error .-> R
```

### 4.3 What each node does

| # | Node | Uses LLM? | Reads | Writes | Logic |
|---|---|---|---|---|---|
| 1 | `input_validation` | No | `raw_text` | `clean_text`, `status`, `error` | Trim whitespace. Empty → `status="invalid"`. Over 2,000 chars → `invalid`. Router sends `invalid` straight to node 6. |
| 2 | `activity_extraction` | No | `clean_text` | `segments`, `status` | Cheap pre-check: split on `.`, `;`, `and then`, newlines. If no segment contains a verb-like word or number, `status="empty"`. The segments are a **hint for logging and tests**; Gemini does the real split in node 3, because splitting language well needs the model. |
| 3 | `classification` | **Yes** | `clean_text`, `today`, `mode` | `classification`, or `error` + `status="failed"` | Calls `classify_chain` (Gemini mode) or `mock_classifier` (demo mode). Wrapped in `try/except`; on failure, sets `failed` and the graph still ends in node 6 with a clean error. |
| 4 | `confidence_validation` | No | `classification` | `activities` (with flags), `warnings` | For each activity: `needs_confirmation = confidence < 0.70 or category == UNCATEGORIZED`. Also drops numbers the text does not support (see §5.4). Never changes the category. |
| 5 | `progress_calculation` | No | `activities`, `goals` | `activities` (with `metric`, `impact_score`) | Pure functions from `app/scoring.py`. Computes each activity's own contribution (§5.1). It does **not** compute totals, because the backend has no history. |
| 6 | `response_generation` | No | everything | `summary`, final `status` | Builds the API response. If `status` is `invalid`, `empty` or `failed`, returns a friendly message and no activities. Uses Gemini's summary sentence if present; otherwise a template sentence. |

State after a successful run of the example sentence:

```text
after 1: clean_text="I spent 30 minutes learning LangGraph, saved 2000 rupees and …", status="ok"
after 2: segments=["I spent 30 minutes learning LangGraph", "saved 2000 rupees", "spent two hours playing with my family"]
after 3: classification = 3 activities from Gemini
after 4: activities[*].needs_confirmation = False, False, False
after 5: activities[0].metric = {kind: "minutes", value: 30}, impact_score = 1.0 …
after 6: summary="Learned LangGraph, saved money and spent time playing with family.", status="ok"
```

### 4.4 Logging

Each node logs one line on entry and one on exit: `request_id`, node name, duration in ms, and the keys it wrote (never the API key, never the full user text above debug level). If `LANGSMITH_API_KEY` is set, LangSmith also records the full trace automatically.

---

## 5. The numbers (deterministic rules)

All formulas live in two mirrored files: `backend/app/scoring.py` (per-activity values) and `frontend/lib/scoring.ts` (totals, because only the browser has history). Unit tests cover both with the same fixtures.

### 5.1 Per-activity values (backend, node 5)

| Category | Metric | `impact_score` (0–1) |
|---|---|---|
| SAVINGS | `amount` | `min(amount / goals.savings.daily_amount, 1)` |
| CAREER_BUILDING | `duration_minutes` | `min(minutes / goals.career.daily_minutes, 1)` |
| HEALTHY_LIFE | `duration_minutes` | `min(minutes / goals.health.daily_minutes, 1)` |
| FAMILY_TIME | `duration_minutes` | `min(minutes / goals.family.daily_minutes, 1)` |

- If the metric is null (user didn't say a number): `impact_score = 0.5` and `metric_estimated = true`. It counts as one activity but adds **0** to goal totals.
- `impact == NEGATIVE`: `impact_score = 0`, and it adds 0 to totals (for SAVINGS it is shown as money spent, not subtracted from savings, to keep the rule simple).
- `UNCATEGORIZED`: not placed on the chart until the user picks a category.
- Daily target = the user's weekly target ÷ 7.

### 5.2 Totals (frontend, recalculated on every add / edit / delete)

For a period P (week = last 7 days, month = last 30 days) and a category:

```text
activity_count     = number of saved activities in P
progress_value     = sum of metric values in P (minutes or amount)
goal_completion %  = min(progress_value / target_for_P, 1) × 100
consistency        = distinct days in P with ≥1 positive activity ÷ days in P
momentum_score     = round(100 × (0.6 × goal_completion/100 + 0.4 × consistency))
overall momentum   = average of the four category momentum scores
```

Weekly/monthly trends = the same `momentum_score` computed for each day (rolling 7-day window), drawn as a line.

Weights (0.6 / 0.4) and the confirmation threshold (0.70) are constants in one config file, shown on the Settings page so the rules are transparent.

### 5.3 Quadrant chart coordinates

Classification decides **which quadrant**. These rules decide **where inside it**.

```text
            Consistency ↑
   Q1 CAREER BUILDING  |  Q2 SAVINGS
        (green)        |    (blue)
  ─────────────────────┼──────────────────  Impact →
   Q3 HEALTHY LIFE     |  Q4 FAMILY TIME
       (violet)        |    (amber)
```

Each marker has two values from 0 to 1:
- `x = impact_score` (§5.1)
- `y = consistency` of that category over the 7 days ending on the activity's date

Inside each quadrant, **stronger points sit further from the centre** (the centre is "weak, inconsistent", the outer corners are "strong, consistent"). So for a quadrant cell with a 6 % inner padding:

```text
distance_from_centre_x = 0.06 + 0.88 × x
distance_from_centre_y = 0.06 + 0.88 × y
Q1 (top-left)    → left of centre, above centre
Q2 (top-right)   → right of centre, above centre
Q3 (bottom-left) → left of centre, below centre
Q4 (bottom-right)→ right of centre, below centre
```

This makes the four categories read as one shape that grows outward, rather than four separate boxes. A faint ring per quadrant shows that category's `momentum_score`.

Drag and drop:
- Drag **within** a quadrant → stores `position_override {x, y}` on the activity; a small "moved" badge and a "reset position" action appear.
- Drag **into another** quadrant → asks "Move to Savings?"; on yes, changes `category` and recalculates (same as editing).

### 5.4 Guarding against invented numbers

Node 4 checks that every non-null `duration_minutes` or `amount` has a matching number (or number word like "two") in the original text. If not, it sets the value to null and adds a warning ("Removed a duration that wasn't in your message"). The prompt says this too, but code makes it a guarantee.

---

## 6. Data shapes

### 6.1 Pydantic (what Gemini must return)

```python
# backend/app/schemas.py
class Category(str, Enum):
    SAVINGS = "SAVINGS"; FAMILY_TIME = "FAMILY_TIME"
    CAREER_BUILDING = "CAREER_BUILDING"; HEALTHY_LIFE = "HEALTHY_LIFE"
    UNCATEGORIZED = "UNCATEGORIZED"

class Impact(str, Enum):
    POSITIVE = "POSITIVE"; NEUTRAL = "NEUTRAL"; NEGATIVE = "NEGATIVE"

class ClassifiedActivity(BaseModel):
    description: str = Field(max_length=80)
    category: Category
    confidence: float = Field(ge=0, le=1)
    impact: Impact
    duration_minutes: int | None = Field(default=None, ge=0, le=1440)
    amount: float | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    reason: str

class ClassificationResult(BaseModel):
    activities: list[ClassifiedActivity]
    summary: str
```

The `Field(...)` descriptions are sent to Gemini as part of the schema, so they double as instructions.

### 6.2 API contract

`POST /api/activities/text`

```json
// request
{ "text": "I spent 30 minutes learning LangGraph, saved 2000 rupees and spent two hours playing with my family.",
  "today": "2026-12-11",
  "goals": { "savings": {"weekly_amount": 10000, "currency": "INR"},
             "career": {"weekly_minutes": 300},
             "health": {"weekly_minutes": 210},
             "family": {"weekly_minutes": 600} } }

// response 200
{ "mode": "gemini",               // or "demo" — UI shows a "Demo AI" badge
  "status": "ok",                 // ok | empty | invalid | failed
  "activities": [
    { "description": "Learned LangGraph", "category": "CAREER_BUILDING",
      "confidence": 0.96, "impact": "POSITIVE",
      "duration_minutes": 30, "amount": null, "currency": null,
      "reason": "Professional skill development.",
      "needs_confirmation": false,
      "metric": {"kind": "minutes", "value": 30},
      "impact_score": 0.70, "metric_estimated": false }
  ],
  "summary": "Learned LangGraph, saved money and spent time playing with family.",
  "warnings": [] }
```

(`impact_score` 0.70 = 30 ÷ (300 ÷ 7 ≈ 42.9).)

`POST /api/activities/voice/transcribe` – multipart field `audio` (webm/ogg/mp4/wav, ≤ 10 MB, ≤ 2 min) → `{ "mode": "gemini", "transcript": "..." }`. Empty audio → 422.

`GET /api/health` → `{ "status": "ok", "mode": "gemini" | "demo", "model": "<GEMINI_MODEL>" }`.

Errors use FastAPI's normal `{ "detail": "..." }` with 400/413/422/502. Gemini failures become 502 with a safe message.

### 6.3 Browser storage

```ts
// frontend/lib/storage/types.ts
interface StorageService {
  listActivities(): Promise<Activity[]>;
  addActivities(a: NewActivity[]): Promise<Activity[]>;
  updateActivity(id: string, patch: Partial<Activity>): Promise<Activity>;
  deleteActivity(id: string): Promise<void>;
  getGoals(): Promise<Goals>;        saveGoals(g: Goals): Promise<void>;
  getSettings(): Promise<Settings>;  saveSettings(s: Settings): Promise<void>;
  exportJson(): Promise<string>;
  loadDemoData(): Promise<void>;     clearDemoData(): Promise<void>;
  resetAll(): Promise<void>;
}
```

`LocalStorageService` implements it with keys `lm.v1.activities`, `lm.v1.goals`, `lm.v1.settings`. Methods are `async` on purpose: a future `ApiStorageService` backed by a database can replace it without touching any component. Demo activities carry `source: "demo"` so "clear demo data" removes only those. The API key is never stored in the browser.

---

## 7. Demo mode

If `GOOGLE_API_KEY` is not set, the backend starts in demo mode:
- `classification` calls `mock_classifier`: keyword rules ("saved", "₹" → SAVINGS; "gym", "run" → HEALTHY_LIFE; …) and a regex for numbers. Confidence is fixed at 0.6 so everything is flagged for review.
- `transcribe` returns 503 with "Voice needs a Gemini key" (we don't fake a transcript).
- Every response has `"mode": "demo"`, and the UI shows a visible "Demo AI – not Gemini" badge.

The graph is identical in both modes; only the function inside node 3 changes. This is a good place to see that **the graph doesn't care what's inside a node**.

---

## 8. Where the prompts live

Runtime prompts are plain Markdown files, one per task, so you can read and tune them without touching Python:

| File | Used by | Placeholders |
|---|---|---|
| [backend/app/prompts/classify_activities.md](../backend/app/prompts/classify_activities.md) | `classify_chain` (system message) | `{today}` |
| [backend/app/prompts/transcribe_audio.md](../backend/app/prompts/transcribe_audio.md) | transcription call | none |

```python
# backend/app/prompts/__init__.py
from functools import cache
from pathlib import Path

@cache
def load_prompt(name: str) -> str:
    return (Path(__file__).parent / f"{name}.md").read_text(encoding="utf-8")
```

Rules for editing them: `ChatPromptTemplate` treats `{word}` as a variable, so write a literal brace as `{{` / `}}`. Don't describe the JSON format in the prompt; `with_structured_output` already sends the schema. After editing, run `pytest tests/test_classification_examples.py`.

---

## 9. Folder layout

```text
ai-life-momentum/
├── PROMPT.md                  # original build brief
├── README.md
├── docs/                      # this spec + the docs listed in PROMPT.md §14
├── backend/
│   ├── requirements.txt
│   ├── .env.example           # GOOGLE_API_KEY, GEMINI_MODEL, CORS_ORIGINS, LANGSMITH_*
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, routes
│   │   ├── config.py          # settings from env; decides gemini vs demo mode
│   │   ├── schemas.py         # Pydantic models (§6.1)
│   │   ├── scoring.py         # per-activity rules (§5.1)
│   │   ├── prompts/           # *.md prompt files (§8)
│   │   ├── ai/
│   │   │   ├── classifier.py  # LangChain chain
│   │   │   ├── mock.py        # demo-mode classifier
│   │   │   └── transcriber.py # Gemini audio → text
│   │   └── graph/
│   │       ├── state.py       # ActivityState
│   │       ├── nodes.py       # the six node functions
│   │       └── workflow.py    # StateGraph wiring
│   └── tests/
└── frontend/
    ├── .env.example           # NEXT_PUBLIC_API_URL=http://localhost:8000
    ├── app/                   # Next.js routes: /, /activities, /insights, /goals, /settings
    ├── components/            # quadrant-matrix, composer, timeline, …
    └── lib/
        ├── api.ts             # calls to FastAPI
        ├── scoring.ts         # totals + coordinates (§5.2, §5.3)
        └── storage/           # StorageService + LocalStorageService
```

---

## 10. Deployment shape

- **Frontend** → Vercel. Only env var: `NEXT_PUBLIC_API_URL` (public, it's just a URL).
- **Backend** → any Python host that runs a long-lived `uvicorn` (e.g. Render, Railway, Fly.io, Cloud Run). Env: `GOOGLE_API_KEY`, `GEMINI_MODEL`, `CORS_ORIGINS=https://<your-app>.vercel.app`. Vercel's Python functions can also host FastAPI; evaluate this against classification latency and audio upload size before choosing it.
- Locally: frontend on `:3000`, backend on `:8000`, `CORS_ORIGINS=http://localhost:3000`.

---

## 11. Build order (matches PROMPT.md §15)

1. **UI with mock data** – quadrant matrix, composer (fake delay), timeline, goals. `scoring.ts` + tests.
2. **Backend** – schemas, prompt files, `classify_chain`, graph, `/text`, demo mode. Test each node alone, then the graph.
3. **Voice** – MediaRecorder hook, `/voice/transcribe`.
4. **Wire up** – composer → API → review sheet → `StorageService` → chart animates.
5. **Docs, tests, deploy config.**

---

## 12. Glossary

| Term | In one line |
|---|---|
| Chain | `prompt \| model \| parser`: data flows left to right once. |
| Structured output | Asking the model to answer in a schema and getting a validated object back. |
| Prompt template | Text with `{placeholders}` filled in at call time. |
| Graph | Steps (nodes) connected by arrows (edges), run by LangGraph. |
| State | The dict every node reads and partially updates. Lives only for one request here. |
| Node | A Python function `state -> partial state`. |
| Conditional edge | A router function that picks the next node from the state. |
| `compile()` | Turns the graph definition into something you can `.invoke()`. |
| Demo mode | No API key: same graph, rule-based classifier, clearly labelled. |
| Impact score | 0–1, how much one activity moved its daily target. Code, not AI. |
| Momentum score | 0–100 per category, from goal completion and consistency. Code, not AI. |
