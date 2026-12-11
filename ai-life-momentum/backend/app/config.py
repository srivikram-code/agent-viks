"""All settings and tunable business constants live here.

Values come from backend/.env (see .env.example). There is no demo mode:
if GOOGLE_API_KEY is missing, AI endpoints return 503.
"""

import os
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite").strip()
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
APP_TIMEZONE = ZoneInfo(os.getenv("APP_TIMEZONE", "Asia/Kolkata"))

# Business rules (shown to the user on the dashboard so they are transparent)
CONFIDENCE_THRESHOLD = 0.70   # below this, an activity waits for user confirmation
GOAL_WEIGHT = 0.6             # momentum = 60% goal completion ...
CONSISTENCY_WEIGHT = 0.4      # ... + 40% consistency (active days / days)
UNKNOWN_METRIC_IMPACT = 0.5   # impact score when the user gave no number
MAX_INPUT_CHARS = 2000
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MIN_AUDIO_BYTES = 1024
RECENT_CONTEXT_ACTIVITIES = 10


def gemini_configured() -> bool:
    return bool(GOOGLE_API_KEY)


def now() -> datetime:
    return datetime.now(APP_TIMEZONE)


def today() -> date:
    return now().date()
