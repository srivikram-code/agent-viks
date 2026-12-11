"""The shared 'clipboard' every node reads from and writes to.

A fresh state is created for each request; nodes return only the keys they change.
Long-lived data (old activities, goals, chat) lives in app.memory, not here.
"""

from datetime import datetime
from typing import TypedDict

from app.schemas import (
    Activity, ClassificationResult, Dashboard, Goals, InputMode, MessageView, Period, TurnStatus,
)


class ActivityState(TypedDict, total=False):
    # set by the API route
    raw_text: str
    input_mode: InputMode
    period: Period
    now: datetime
    # load_memory
    goals: Goals
    history: list[Activity]
    # validate_input
    clean_text: str
    # classify_activities
    classification: ClassificationResult | None
    # check_confidence
    activities: list[Activity]
    # always present
    status: TurnStatus
    error: str | None
    warnings: list[str]
    # calculate_progress
    dashboard: Dashboard
    # build_response
    user_message: MessageView
    assistant_message: MessageView
