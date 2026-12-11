"""FastAPI entry point. Run: uvicorn app.main:app --reload --port 8000"""

import logging

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app import config, scoring
from app.ai.classifier import GeminiNotConfigured
from app.ai.transcriber import transcribe
from app.graph.workflow import run
from app.memory import memory
from app.schemas import (
    ActivityPatch, Dashboard, Goals, GoalsUpdate, Period, StateResponse, TextRequest, TranscriptResponse,
    TurnResponse,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("momentum.api")

app = FastAPI(title="AI Life Momentum API", version="0.2.0")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])


def _require_gemini() -> None:
    if not config.gemini_configured():
        raise HTTPException(503, "Gemini is not configured. Set GOOGLE_API_KEY in backend/.env and restart.")


def _dashboard(period: Period) -> Dashboard:
    return scoring.build_dashboard(memory.list_activities(), memory.get_goals(), period, config.now())


@app.get("/api/health")
def health():
    return {"status": "ok", "gemini_configured": config.gemini_configured(), "model": config.GEMINI_MODEL}


@app.get("/api/state", response_model=StateResponse)
def get_state(period: Period = Query("week")):
    """Everything the UI needs on load: chat history + metrics, rebuilt from static memory."""
    acts, goals, now = memory.list_activities(), memory.get_goals(), config.now()
    return StateResponse(
        gemini_configured=config.gemini_configured(), model=config.GEMINI_MODEL,
        messages=scoring.message_views(memory.list_messages(), acts, goals, now.date()),
        dashboard=scoring.build_dashboard(acts, goals, period, now),
    )


@app.get("/api/dashboard", response_model=Dashboard)
def get_dashboard(period: Period = Query("week")):
    return _dashboard(period)


@app.post("/api/activities/text", response_model=TurnResponse)
def submit_text(req: TextRequest):
    """Text (typed or transcribed) -> LangGraph -> saved activities + fresh metrics."""
    _require_gemini()
    state = run(req.text, req.input_mode, req.period)
    return TurnResponse(user_message=state["user_message"],
                        assistant_message=state["assistant_message"], dashboard=state["dashboard"])


@app.post("/api/activities/voice/transcribe", response_model=TranscriptResponse)
async def transcribe_voice(audio: UploadFile = File(...)):
    _require_gemini()
    data = await audio.read()
    if len(data) < config.MIN_AUDIO_BYTES:
        raise HTTPException(422, "The recording was empty. Hold the mic a little longer.")
    if len(data) > config.MAX_AUDIO_BYTES:
        raise HTTPException(413, "The recording is too long. Keep it under about 2 minutes.")
    try:
        text = transcribe(data, audio.content_type or "audio/webm")
    except GeminiNotConfigured as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        log.exception("Transcription failed")
        raise HTTPException(502, f"Gemini couldn't transcribe that ({type(e).__name__}). Try again or type it.")
    if not text:
        raise HTTPException(422, "I couldn't hear any speech in that recording.")
    return TranscriptResponse(transcript=text)


@app.patch("/api/activities/{activity_id}", response_model=StateResponse)
def patch_activity(activity_id: str, patch: ActivityPatch):
    """Confirm a flagged activity or move it to another category."""
    if memory.update_activity(activity_id, patch.category, patch.confirm) is None:
        raise HTTPException(404, "Activity not found.")
    return get_state(patch.period)


@app.delete("/api/activities/{activity_id}", response_model=StateResponse)
def delete_activity(activity_id: str, period: Period = Query("week")):
    if not memory.delete_activity(activity_id):
        raise HTTPException(404, "Activity not found.")
    return get_state(period)


@app.put("/api/goals", response_model=StateResponse)
def put_goals(update: GoalsUpdate):
    memory.set_goals(Goals(**update.model_dump(exclude={"period"})))
    return get_state(update.period)


@app.post("/api/reset", response_model=StateResponse)
def reset(period: Period = Query("week")):
    memory.reset()
    return get_state(period)
