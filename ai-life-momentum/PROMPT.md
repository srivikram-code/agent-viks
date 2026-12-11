# AI Life Momentum – Build Prompt (source of truth)

> This file holds the original product/build prompt exactly as given.
> The plain-language explanation of how the system works is in [docs/SPEC.md](docs/SPEC.md).
> The prompts sent to Gemini at runtime live in [backend/app/prompts/](backend/app/prompts/).
>
> **Later decisions override parts of this brief:** no mock or demo data, all logic in Python,
> static in-process memory instead of localStorage, and a chat-style UI with a mic.
> See [docs/SPEC.md §0](docs/SPEC.md#0-decisions-that-override-the-original-brief).

---

## Part 1 – Product and engineering brief

# Project: AI Life Momentum – Premium AI Classification Dashboard

Act as a Senior Product Designer, Senior Full-Stack Engineer, and AI Agent Architect.

Build a complete working MVP called AI Life Momentum.

IMPORTANT CHANGES:
- Do NOT implement database support in this version.
- Do NOT use PostgreSQL, SQLite, SQLAlchemy, Alembic, Docker, or database migrations.
- Use browser localStorage for frontend activity persistence.
- Use in-memory LangGraph state for each processing request.
- Focus heavily on exceptional UI/UX quality.
- The dashboard must look like a premium commercial SaaS product, not a basic admin dashboard.

The application must run locally and support deployment to Vercel.

# 1. Product Objective

Users describe daily activities using text or microphone input.

Gemini understands the input, identifies individual activities, classifies them into four life categories, evaluates their impact, and updates the quadrant dashboard.

Example:

"I spent 30 minutes learning LangGraph, saved 2000 rupees and spent two hours playing with my family."

Identify three separate activities:

- Learning LangGraph → Career Building.
- Saved ₹2,000 → Savings.
- Playing with family → Family Time.

Support multiple activities in one submission.

# 2. Four Categories

1. Savings
2. Family Time
3. Career Building
4. Healthy Life

Each category has:
- Score.
- Goal completion percentage.
- Activity count.
- Weekly trend.
- Monthly trend.
- Recent activities.
- User-configurable targets.

# 3. CRITICAL: UI DESIGN

Do not generate a generic dashboard.

The UI is the most important part of this MVP.

Design inspiration:
- Linear.
- Apple Health.
- Premium fintech analytics.
- Modern productivity applications.
- Sophisticated editorial dashboards.

Design requirements:

- Premium, minimal, polished design.
- Excellent typography.
- Beautiful spacing.
- Sophisticated color palette.
- Subtle gradients.
- Soft shadows.
- Smooth micro-interactions.
- Responsive layouts.
- Excellent desktop experience.
- Carefully designed mobile experience.

Prefer a refined light theme with warm off-white backgrounds, deep ink typography, and restrained category accent colors. A polished dark theme can be added as an option.

Avoid:
- Four ordinary colored cards as the main visualization.
- Excessive gradients.
- Oversized icons.
- Excessive rounded containers.
- Generic template-like layouts.
- Unnecessary borders.
- Cluttered dashboards.

## Main dashboard structure

LEFT SIDEBAR:

- Life Momentum logo.
- Dashboard.
- Activities.
- Insights.
- Goals.
- Settings.

TOP HEADER:

- Greeting.
- Current date.
- Overall momentum score.
- Weekly/monthly period selector.

HERO SECTION:

Show a large, visually impressive FOUR-QUADRANT VISUALIZATION.

This must be the visual centerpiece.

Requirements:
- Clearly visible central horizontal and vertical axes.
- Four distinct quadrant regions.
- Category names and scores.
- Beautiful data points or visual progress indicators.
- Category-specific restrained colors.
- Interactive hover tooltips.
- Clickable quadrants.
- Animated progress changes.
- Responsive scaling.

Give each quadrant a distinctive identity:

Savings: blue.
Family Time: warm amber.
Career Building: green.
Healthy Life: violet.

Do not just create a 2x2 grid of colored boxes and call it a quadrant chart.

Create an actual quadrant visualization with a clear visual relationship between the four categories.

If useful, include a separate momentum-versus-consistency plot with labelled axes, but do not confuse that plot with the four-category dashboard.

Below the hero:

- Daily activity timeline.
- Recent AI classifications.
- Weekly momentum trend.
- AI-generated daily summary.
- Goal completion overview.

## Activity input experience

Create a beautiful floating activity composer.

Two modes:

TEXT:
- Multiline input.
- Placeholder: "What did you accomplish today?"
- Submit button.
- Loading animation.
- AI processing state.

VOICE:
- Large microphone interaction.
- Recording animation.
- Start/stop recording.
- Transcript preview.
- Editable transcription.
- Submit for classification.

Make this component feel like a premium AI assistant rather than a normal form.

# 4. Frontend Technology

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide icons.
- Recharts or a suitable charting library.
- Framer Motion for subtle animations.

Use reusable components.

# 5. Backend and AI

Backend:
- Python.
- FastAPI.
- Pydantic.
- LangChain.
- LangGraph.
- Google Gemini API.

Create a clean backend architecture.

Use the current supported Google GenAI SDK and Gemini model names. Do not guess outdated SDK methods.

All Gemini calls must happen on the backend.

Never expose API keys in frontend code.

# 6. Voice Transcription

Use browser MediaRecorder.

Workflow:

Microphone
→ Record audio
→ Send audio to FastAPI
→ Gemini transcription
→ Return transcript
→ User reviews and edits
→ Submit transcript
→ LangGraph classification

Handle:
- Permission denial.
- Unsupported browser.
- Empty audio.
- Network errors.
- Recording state.

Text and voice must use the same classification workflow after transcription.

# 7. LangChain

Use LangChain for:

- Gemini integration.
- Prompt templates.
- Structured output.
- Pydantic schemas.
- LLM response validation.

The classification result must be structured.

Example:

```json
{
  "activities": [
    {
      "description": "Learned LangGraph",
      "category": "CAREER_BUILDING",
      "confidence": 0.96,
      "impact": "POSITIVE",
      "duration_minutes": 30,
      "amount": null,
      "currency": null,
      "reason": "Professional skill development"
    }
  ],
  "summary": "Made progress in career development."
}
```

Support multiple activities.

Never invent durations, money amounts, or accomplishments.

# 8. LangGraph

Implement an actual LangGraph workflow.

Nodes:

1. input_validation
2. activity_extraction
3. classification
4. confidence_validation
5. progress_calculation
6. response_generation

Use:
- Typed shared state.
- Nodes.
- Edges.
- Conditional routing.
- Error handling.
- Structured output.
- Logging.

Low-confidence activities should be flagged for user confirmation.

Do not silently force uncertain classifications.

Keep the first version simple. Do not create unnecessary sub-agents.

The graph should run independently for each processing request.

# 9. Progress Calculation

Implement transparent business rules.

Separate:

- Goal completion percentage.
- Momentum score.
- Activity count.

Examples:
- Savings: amount saved against user-defined target.
- Family: quality-time duration against target.
- Career: learning duration against target.
- Healthy Life: activity duration against target.

Allow goals to be configured.

Do not let Gemini invent scores.

Allow users to edit and delete activities.

Recalculate progress when activities change.

# 10. Data Persistence – NO DATABASE

Do not implement any database.

Use:
- localStorage for activities.
- localStorage for goals.
- localStorage for user settings.
- React state for active UI.
- LangGraph in-memory state during processing.

Implement a clean storage service abstraction so that a database can be introduced in a future version without rewriting the UI.

Include:
- Demo data.
- Clear demo data option.
- Export activities as JSON.
- Reset application option.

Clearly document that localStorage is browser-specific and does not synchronize between devices.

Do not persist Gemini API keys in localStorage.

The backend should remain stateless between requests.

# 11. API Endpoints

Create:

POST /api/activities/text
POST /api/activities/voice/transcribe
GET /api/health

The frontend can retrieve saved activities directly from localStorage.

Do not add unnecessary CRUD backend APIs when the browser handles local persistence.

# 12. Local Execution

Support Windows development.

Backend:

```
cd backend
python -m venv .venv
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Frontend:

```
cd frontend
npm install
npm run dev
```

Provide:
- .env.example.
- Backend configuration.
- Frontend configuration.
- Clear startup instructions.

The application must support demo mode without a Gemini API key.

In demo mode, clearly identify mock AI results rather than pretending a real Gemini request happened.

# 13. Vercel Deployment

Deploy the Next.js frontend to Vercel.

Keep the Python FastAPI/LangGraph backend independently deployable.

If Vercel's Python runtime supports the chosen FastAPI/LangGraph implementation and required execution duration, provide the appropriate Vercel configuration.

Otherwise, deploy the Python API to a suitable Python hosting service and configure the Vercel frontend to use its public HTTPS API URL.

The architecture must support both local and production API URLs.

Document environment variables and deployment steps.

Never expose Gemini API keys.

# 14. Documentation

Create:

- README.md
- docs/ARCHITECTURE.md
- docs/LANGCHAIN_VS_LANGGRAPH.md
- docs/AGENT_WORKFLOW.md
- docs/LOCAL_SETUP.md
- docs/VERCEL_DEPLOYMENT.md
- docs/CLASSIFICATION_EXAMPLES.md

Explain everything in simple language.

Especially:

LANGCHAIN:
- What it is.
- Why we use it.
- Gemini integration.
- Prompt templates.
- Structured output.
- Difference from direct Gemini REST calls.

LANGGRAPH:
- What a graph is.
- Nodes.
- Edges.
- Shared state.
- Conditional routing.
- State transitions.
- Why it is useful.

Include Mermaid architecture and workflow diagrams.

Explain the actual code used in this application.

# 15. Implementation Phases

Phase 1:
Build the premium UI with mock data.
Complete the quadrant visualization and responsive dashboard.

Phase 2:
Implement FastAPI and Gemini text classification.
Implement LangChain and LangGraph.

Phase 3:
Implement microphone recording and Gemini transcription.

Phase 4:
Connect real classification to the dashboard.
Implement localStorage persistence and goal calculations.

Phase 5:
Write documentation, tests, and deployment configuration.

# 16. Final Expectations

Do not stop at a design proposal.

Build the working application.

Prioritize visual quality and usability.

Before finishing:
- Verify local frontend startup.
- Verify backend startup.
- Test text classification.
- Test voice transcription where credentials and microphone access are available.
- Verify demo mode.
- Verify localStorage persistence.
- Verify the Vercel configuration.
- Document anything that cannot be tested.

Deliver a complete working repository with clear setup instructions.

---

## Part 2 – Quadrant chart requirement (overrides Part 1 where they conflict)

## IMPORTANT UI REQUIREMENT – PROFIT.CO-STYLE QUADRANT CHART

Use the visual design and interaction patterns of the Profit.co four-quadrant priority matrix as the reference.

Do not create four separate dashboard cards.

Create one large 2×2 quadrant matrix with:

- Central horizontal and vertical dividing lines.
- Clearly labelled X and Y axes.
- Four independently styled quadrants.
- Quadrant titles and descriptions.
- Activity markers positioned inside the quadrants.
- Hover tooltips showing activity details.
- Clickable activities.
- Drag-and-drop activity repositioning if practical.
- Smooth transitions when activities move.
- Responsive design.

Map the four life categories into the four quadrants:

- Q1: Career Building
- Q2: Savings
- Q3: Healthy Life
- Q4: Family Time

IMPORTANT:
The chart should support individual activity markers, not just category-level scores.

Use configurable impact and consistency values to position activities on the X and Y axes.

Keep category classification separate from chart positioning. The AI classifies activities; deterministic business rules calculate their coordinates.

Include an activity legend, quadrant filters, and a category detail panel.

Use a polished Profit.co-inspired visual style without copying proprietary assets or branding.
