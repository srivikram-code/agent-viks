"""Pydantic models.

Three groups:
1. What Gemini must return (ClassifiedActivity, ClassificationResult).
2. What we keep in static memory (Activity, ChatMessage, Goals).
3. What the API sends to the UI (the *View models and Dashboard).
   These are fully computed and formatted, so the UI only renders them.
"""

from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


class Category(str, Enum):
    CAREER_BUILDING = "CAREER_BUILDING"
    SAVINGS = "SAVINGS"
    HEALTHY_LIFE = "HEALTHY_LIFE"
    FAMILY_TIME = "FAMILY_TIME"
    UNCATEGORIZED = "UNCATEGORIZED"


# Quadrant order: Q1 top-left, Q2 top-right, Q3 bottom-left, Q4 bottom-right
TRACKED: list[Category] = [
    Category.CAREER_BUILDING,
    Category.SAVINGS,
    Category.HEALTHY_LIFE,
    Category.FAMILY_TIME,
]


class Impact(str, Enum):
    POSITIVE = "POSITIVE"
    NEUTRAL = "NEUTRAL"
    NEGATIVE = "NEGATIVE"


InputMode = Literal["text", "voice"]
Period = Literal["week", "month"]
TurnStatus = Literal["ok", "empty", "invalid", "failed"]


# ---------- 1. Gemini structured output ----------

class ClassifiedActivity(BaseModel):
    """One activity found in the user's message. Field descriptions are sent to Gemini."""

    description: str = Field(description="Short past-tense phrase in the user's terms, at most 8 words.")
    category: Category = Field(description="Exactly one life category; UNCATEGORIZED if none fits.")
    confidence: float = Field(ge=0, le=1, description="0-1 certainty about the CATEGORY. Below 0.7 means ambiguous.")
    impact: Impact = Field(description="POSITIVE helps the category, NEGATIVE hurts it, NEUTRAL if unclear.")
    duration_minutes: int | None = Field(default=None, ge=0, le=1440, description="Minutes, only if the user stated a time. Else null.")
    amount: float | None = Field(default=None, ge=0, description="Money amount, only if the user stated one. Else null.")
    currency: str | None = Field(default=None, description="ISO 4217 code like INR or USD, only if stated or implied by a symbol. Else null.")
    reason: str = Field(description="One short sentence explaining the category choice.")


class ClassificationResult(BaseModel):
    activities: list[ClassifiedActivity] = Field(description="Every separate activity in the message, in order. Empty if none.")
    summary: str = Field(description="One neutral sentence describing what the user did. No praise, no scores.")


# ---------- 2. Static memory records ----------

class Activity(ClassifiedActivity):
    id: str
    message_id: str
    day: date
    created_at: datetime
    input_mode: InputMode
    needs_confirmation: bool
    warnings: list[str] = []


class Goals(BaseModel):
    savings_weekly_amount: float = Field(default=7000, gt=0)
    currency: str = "INR"
    career_weekly_minutes: int = Field(default=300, gt=0)
    health_weekly_minutes: int = Field(default=210, gt=0)
    family_weekly_minutes: int = Field(default=600, gt=0)


class ChatMessage(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    text: str
    created_at: datetime
    input_mode: InputMode | None = None
    status: TurnStatus | None = None
    activity_ids: list[str] = []
    warnings: list[str] = []


# ---------- 3. API views (already computed, UI only renders) ----------

class ActivityView(BaseModel):
    id: str
    description: str
    category: Category
    category_label: str
    confidence_pct: int
    impact: Impact
    metric_label: str | None
    reason: str
    day_label: str
    needs_confirmation: bool
    impact_score_pct: int
    warnings: list[str]


class MessageView(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    text: str
    time_label: str
    input_mode: InputMode | None
    status: TurnStatus | None
    activities: list[ActivityView]
    warnings: list[str]


class TrendPoint(BaseModel):
    day: date
    label: str
    value: int


class CategoryStats(BaseModel):
    category: Category
    label: str
    quadrant: str
    description: str
    activity_count: int
    pending_count: int
    progress_label: str
    goal_completion_pct: int
    consistency_pct: int
    momentum_score: int
    trend: list[TrendPoint]
    recent: list[ActivityView]


class QuadrantPoint(BaseModel):
    activity_id: str
    category: Category
    description: str
    metric_label: str | None
    day_label: str
    x: float  # 0 (left edge) .. 1 (right edge) of the whole chart
    y: float  # 0 (top edge) .. 1 (bottom edge) of the whole chart
    impact_pct: int
    consistency_pct: int
    needs_confirmation: bool


class Rules(BaseModel):
    confidence_threshold_pct: int
    goal_weight_pct: int
    consistency_weight_pct: int
    text: list[str]


class Dashboard(BaseModel):
    period: Period
    period_label: str
    today_label: str
    greeting: str
    overall_momentum: int
    overall_trend: list[TrendPoint]
    total_activities: int
    pending_count: int
    pending: list[ActivityView]
    uncategorized_count: int
    categories: list[CategoryStats]
    points: list[QuadrantPoint]
    goals: Goals
    rules: Rules


class StateResponse(BaseModel):
    gemini_configured: bool
    model: str
    messages: list[MessageView]
    dashboard: Dashboard


class TurnResponse(BaseModel):
    user_message: MessageView
    assistant_message: MessageView
    dashboard: Dashboard


# ---------- Requests ----------

class TextRequest(BaseModel):
    text: str
    input_mode: InputMode = "text"
    period: Period = "week"


class ActivityPatch(BaseModel):
    category: Category | None = None
    confirm: bool = False
    period: Period = "week"


class GoalsUpdate(Goals):
    period: Period = "week"


class TranscriptResponse(BaseModel):
    transcript: str
