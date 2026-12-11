"""The seven graph nodes. Each is a plain function: state in -> partial state out.

Only classify_activities talks to Gemini. Everything else is ordinary Python.
"""

import logging
import re
import time
from functools import wraps

from app import config, scoring
from app.ai.classifier import GeminiNotConfigured, classify
from app.graph.state import ActivityState
from app.memory import memory, new_id
from app.schemas import Activity, Category, ChatMessage

log = logging.getLogger("momentum.graph")


def logged(fn):
    """Log entry, exit, duration and which keys each node wrote."""
    @wraps(fn)
    def wrapper(state: ActivityState) -> dict:
        start = time.perf_counter()
        log.info("-> %s", fn.__name__)
        out = fn(state)
        log.info("<- %s %.0fms wrote=%s status=%s", fn.__name__,
                 (time.perf_counter() - start) * 1000, sorted(out), out.get("status", state.get("status")))
        return out
    return wrapper


# 1 ---------------------------------------------------------------
@logged
def load_memory(state: ActivityState) -> dict:
    """Pick up old data: goals and everything logged before this request."""
    return {"goals": memory.get_goals(), "history": memory.list_activities(),
            "warnings": [], "error": None, "status": "ok"}


# 2 ---------------------------------------------------------------
@logged
def validate_input(state: ActivityState) -> dict:
    text = re.sub(r"\s+", " ", state.get("raw_text", "")).strip()
    if not text:
        return {"clean_text": "", "status": "invalid", "error": "Tell me something you did today."}
    if len(text) > config.MAX_INPUT_CHARS:
        return {"clean_text": text, "status": "invalid",
                "error": f"That's a bit long. Keep it under {config.MAX_INPUT_CHARS} characters."}
    return {"clean_text": text}


# 3 ---------------------------------------------------------------
@logged
def classify_activities(state: ActivityState) -> dict:
    """The only LLM step: Gemini splits the message into activities and labels each one."""
    recent = state["history"][-config.RECENT_CONTEXT_ACTIVITIES:]
    recent_text = "\n".join(
        f"- {a.day.isoformat()}: {a.description} ({a.category.value})" for a in recent
    ) or "(none yet)"
    try:
        result = classify(state["clean_text"], state["now"].date().isoformat(), recent_text)
    except GeminiNotConfigured as e:
        return {"classification": None, "status": "failed", "error": str(e)}
    except Exception as e:  # network, quota, schema validation...
        log.exception("Gemini classification failed")
        return {"classification": None, "status": "failed",
                "error": f"Gemini couldn't process that right now ({type(e).__name__}). Please try again."}
    if not result.activities:
        return {"classification": result, "status": "empty"}
    return {"classification": result}


# 4 ---------------------------------------------------------------
_TIME_WORDS = re.compile(r"\b(\d+\s*(h|hr|hrs|m|min|mins)|min|mins|minute|minutes|hour|hours|hr|hrs)\b", re.I)
_MONEY_HINT = re.compile(r"\d|\b(hundred|thousand|lakh|lakhs|crore|k|one|two|three|four|five|ten|twenty|fifty)\b", re.I)


@logged
def check_confidence(state: ActivityState) -> dict:
    """Flag uncertain results for the user and drop numbers the message doesn't support.

    Never changes a category: uncertain stays uncertain until the user decides.
    """
    text = state["clean_text"]
    has_time = bool(_TIME_WORDS.search(text))
    has_money = bool(_MONEY_HINT.search(text))
    message_id = new_id()
    activities, warnings = [], list(state.get("warnings", []))
    for c in state["classification"].activities:
        item_warnings = []
        duration, amount, currency = c.duration_minutes, c.amount, c.currency
        if duration is not None and not has_time:
            duration = None
            item_warnings.append("Removed a duration that wasn't in your message.")
        if amount is not None and not has_money:
            amount, currency = None, None
            item_warnings.append("Removed an amount that wasn't in your message.")
        needs = c.confidence < config.CONFIDENCE_THRESHOLD or c.category == Category.UNCATEGORIZED
        activities.append(Activity(
            **c.model_dump(exclude={"duration_minutes", "amount", "currency"}),
            duration_minutes=duration, amount=amount, currency=currency,
            id=new_id(), message_id=message_id, day=state["now"].date(), created_at=state["now"],
            input_mode=state.get("input_mode", "text"), needs_confirmation=needs, warnings=item_warnings,
        ))
        warnings += item_warnings
    return {"activities": activities, "warnings": warnings}


# 5 ---------------------------------------------------------------
@logged
def save_to_memory(state: ActivityState) -> dict:
    memory.add_activities(state["activities"])
    return {}


# 6 ---------------------------------------------------------------
@logged
def calculate_progress(state: ActivityState) -> dict:
    """Recompute every metric from ALL activities in memory (old + new)."""
    return {"dashboard": scoring.build_dashboard(
        memory.list_activities(), memory.get_goals(), state.get("period", "week"), state["now"])}


# 7 ---------------------------------------------------------------
@logged
def build_response(state: ActivityState) -> dict:
    """Write both chat bubbles to memory and shape them for the UI."""
    status = state.get("status", "ok")
    activities = state.get("activities", [])
    now = state["now"]
    if status == "ok":
        flagged = sum(a.needs_confirmation for a in activities)
        reply = state["classification"].summary
        if flagged:
            reply += f" {flagged} of them need{'s' if flagged == 1 else ''} your confirmation before it counts."
    elif status == "empty":
        reply = "I couldn't find an activity in that. Try something like “walked 30 minutes after lunch”."
    else:
        reply = state.get("error") or "Something went wrong."

    user_msg = ChatMessage(id=new_id(), role="user", text=state.get("raw_text", "").strip(),
                           created_at=now, input_mode=state.get("input_mode", "text"))
    bot_msg = ChatMessage(id=activities[0].message_id if activities else new_id(), role="assistant",
                          text=reply, created_at=now, status=status,
                          activity_ids=[a.id for a in activities], warnings=state.get("warnings", []))
    if user_msg.text:  # don't clutter the chat history with blank submissions
        memory.add_message(user_msg)
        memory.add_message(bot_msg)

    dashboard = state.get("dashboard") or scoring.build_dashboard(
        memory.list_activities(), memory.get_goals(), state.get("period", "week"), now)
    acts, goals, today = memory.list_activities(), memory.get_goals(), now.date()
    user_view, bot_view = scoring.message_views([user_msg, bot_msg], acts, goals, today)
    return {"user_message": user_view, "assistant_message": bot_view, "dashboard": dashboard}
