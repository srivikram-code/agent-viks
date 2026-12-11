"""Deterministic business rules. Gemini never produces any number in this file.

Everything the dashboard shows is computed here from the activities in static
memory, then formatted into labels so the UI only has to render.
"""

import hashlib
from datetime import date, datetime, timedelta

from app import config
from app.schemas import (
    Activity, ActivityView, Category, CategoryStats, ChatMessage, Dashboard, Goals,
    Impact, MessageView, Period, QuadrantPoint, Rules, TrendPoint, TRACKED,
)

PERIOD_DAYS: dict[str, int] = {"week": 7, "month": 30}
CONSISTENCY_WINDOW = 7

CATEGORY_META: dict[Category, dict[str, str]] = {
    Category.CAREER_BUILDING: {"label": "Career Building", "quadrant": "Q1",
                               "description": "Learning, skills and work that compounds."},
    Category.SAVINGS: {"label": "Savings", "quadrant": "Q2",
                       "description": "Money saved, invested or not spent."},
    Category.HEALTHY_LIFE: {"label": "Healthy Life", "quadrant": "Q3",
                            "description": "Movement, rest and good food."},
    Category.FAMILY_TIME: {"label": "Family Time", "quadrant": "Q4",
                           "description": "Present, unhurried time together."},
    Category.UNCATEGORIZED: {"label": "Needs a category", "quadrant": "-",
                             "description": "Didn't clearly fit a life area."},
}

CURRENCY_SYMBOLS = {"INR": "₹", "USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥"}


# ---------- small helpers ----------

def label(cat: Category) -> str:
    return CATEGORY_META[cat]["label"]


def weekly_target(cat: Category, goals: Goals) -> float:
    return {
        Category.SAVINGS: goals.savings_weekly_amount,
        Category.CAREER_BUILDING: goals.career_weekly_minutes,
        Category.HEALTHY_LIFE: goals.health_weekly_minutes,
        Category.FAMILY_TIME: goals.family_weekly_minutes,
    }.get(cat, 0.0)


def daily_target(cat: Category, goals: Goals) -> float:
    return weekly_target(cat, goals) / 7


def metric_value(a: Activity) -> float | None:
    """Savings are measured in money; the other three in minutes."""
    return a.amount if a.category == Category.SAVINGS else a.duration_minutes


def counts_toward_progress(a: Activity) -> bool:
    return a.category in TRACKED and not a.needs_confirmation and a.impact != Impact.NEGATIVE


def impact_score(a: Activity, goals: Goals) -> float:
    """0-1: how much of one day's target this single activity covers."""
    if a.category not in TRACKED or a.impact == Impact.NEGATIVE:
        return 0.0
    value = metric_value(a)
    if value is None:
        return config.UNKNOWN_METRIC_IMPACT
    target = daily_target(a.category, goals)
    return min(value / target, 1.0) if target > 0 else 0.0


def in_window(a: Activity, end: date, days: int) -> bool:
    return end - timedelta(days=days - 1) <= a.day <= end


def window_scores(acts: list[Activity], cat: Category, goals: Goals, end: date, days: int) -> dict:
    mine = [a for a in acts if a.category == cat and in_window(a, end, days)]
    counted = [a for a in mine if counts_toward_progress(a)]
    progress = sum(metric_value(a) or 0 for a in counted)
    target = daily_target(cat, goals) * days
    completion = min(progress / target, 1.0) if target > 0 else 0.0
    consistency = len({a.day for a in counted}) / days
    momentum = round(100 * (config.GOAL_WEIGHT * completion + config.CONSISTENCY_WEIGHT * consistency))
    return {
        "activities": mine, "pending": sum(a.needs_confirmation for a in mine),
        "progress": progress, "target": target,
        "completion": completion, "consistency": consistency, "momentum": momentum,
    }


# ---------- formatting ----------

def money(amount: float, currency: str | None) -> str:
    symbol = CURRENCY_SYMBOLS.get((currency or "").upper())
    num = f"{amount:,.0f}" if amount == int(amount) else f"{amount:,.2f}"
    return f"{symbol}{num}" if symbol else f"{num} {currency or ''}".strip()


def minutes(m: float) -> str:
    m = int(round(m))
    h, r = divmod(m, 60)
    if h and r:
        return f"{h}h {r}m"
    return f"{h}h" if h else f"{r} min"


def metric_label(a: Activity) -> str | None:
    parts = []
    if a.duration_minutes is not None:
        parts.append(minutes(a.duration_minutes))
    if a.amount is not None:
        parts.append(money(a.amount, a.currency))
    return " · ".join(parts) or None


def day_label(d: date, today: date) -> str:
    if d == today:
        return "Today"
    if d == today - timedelta(days=1):
        return "Yesterday"
    return d.strftime("%a, %d %b")


def time_label(dt: datetime, today: date) -> str:
    t = dt.strftime("%I:%M %p").lstrip("0")
    return t if dt.date() == today else f"{day_label(dt.date(), today)}, {t}"


def greeting(now: datetime) -> str:
    h = now.hour
    return "Good morning" if h < 12 else "Good afternoon" if h < 17 else "Good evening"


# ---------- views ----------

def activity_view(a: Activity, goals: Goals, today: date) -> ActivityView:
    return ActivityView(
        id=a.id, description=a.description, category=a.category, category_label=label(a.category),
        confidence_pct=round(a.confidence * 100), impact=a.impact, metric_label=metric_label(a),
        reason=a.reason, day_label=day_label(a.day, today), needs_confirmation=a.needs_confirmation,
        impact_score_pct=round(impact_score(a, goals) * 100), warnings=a.warnings,
    )


def message_views(messages: list[ChatMessage], acts: list[Activity], goals: Goals, today: date) -> list[MessageView]:
    by_id = {a.id: a for a in acts}
    return [
        MessageView(
            id=m.id, role=m.role, text=m.text, time_label=time_label(m.created_at, today),
            input_mode=m.input_mode, status=m.status, warnings=m.warnings,
            activities=[activity_view(by_id[i], goals, today) for i in m.activity_ids if i in by_id],
        )
        for m in messages
    ]


def _jitter(activity_id: str) -> tuple[float, float]:
    """Stable small offset so markers with equal scores don't sit on top of each other."""
    h = hashlib.md5(activity_id.encode()).digest()
    return (h[0] / 255 - 0.5) * 0.08, (h[1] / 255 - 0.5) * 0.08


def quadrant_point(a: Activity, acts: list[Activity], goals: Goals, today: date) -> QuadrantPoint:
    """Category picks the quadrant; impact and consistency pick the spot inside it.

    Stronger points sit further from the centre, so the chart grows outward.
    """
    impact = impact_score(a, goals)
    consistency = window_scores(acts, a.category, goals, a.day, CONSISTENCY_WINDOW)["consistency"]
    jx, jy = _jitter(a.id)
    dx = min(max(0.08 + 0.84 * impact + jx, 0.05), 0.95)        # distance from centre, 0..1 of half-width
    dy = min(max(0.08 + 0.84 * consistency + jy, 0.05), 0.95)
    sx, sy = {  # direction from centre: x -1 left / +1 right, y -1 up / +1 down
        Category.CAREER_BUILDING: (-1, -1), Category.SAVINGS: (1, -1),
        Category.HEALTHY_LIFE: (-1, 1), Category.FAMILY_TIME: (1, 1),
    }[a.category]
    return QuadrantPoint(
        activity_id=a.id, category=a.category, description=a.description,
        metric_label=metric_label(a), day_label=day_label(a.day, today),
        x=round(0.5 + sx * dx / 2, 4), y=round(0.5 + sy * dy / 2, 4),
        impact_pct=round(impact * 100), consistency_pct=round(consistency * 100),
        needs_confirmation=a.needs_confirmation,
    )


def progress_label(cat: Category, progress: float, target: float, goals: Goals) -> str:
    if cat == Category.SAVINGS:
        return f"{money(progress, goals.currency)} of {money(target, goals.currency)}"
    return f"{minutes(progress)} of {minutes(target)}"


def build_dashboard(acts: list[Activity], goals: Goals, period: Period, now: datetime) -> Dashboard:
    today = now.date()
    days = PERIOD_DAYS[period]
    trend_days = [today - timedelta(days=i) for i in range(days - 1, -1, -1)]

    categories: list[CategoryStats] = []
    for cat in TRACKED:
        s = window_scores(acts, cat, goals, today, days)
        trend = [
            TrendPoint(day=d, label=d.strftime("%d %b"),
                       value=window_scores(acts, cat, goals, d, CONSISTENCY_WINDOW)["momentum"])
            for d in trend_days
        ]
        recent = sorted(s["activities"], key=lambda a: a.created_at, reverse=True)[:5]
        categories.append(CategoryStats(
            category=cat, label=label(cat), quadrant=CATEGORY_META[cat]["quadrant"],
            description=CATEGORY_META[cat]["description"],
            activity_count=len(s["activities"]), pending_count=s["pending"],
            progress_label=progress_label(cat, s["progress"], s["target"], goals),
            goal_completion_pct=round(s["completion"] * 100),
            consistency_pct=round(s["consistency"] * 100),
            momentum_score=s["momentum"], trend=trend,
            recent=[activity_view(a, goals, today) for a in recent],
        ))

    overall_trend = [
        TrendPoint(day=d, label=d.strftime("%d %b"),
                   value=round(sum(c.trend[i].value for c in categories) / len(categories)))
        for i, d in enumerate(trend_days)
    ]
    in_period = [a for a in acts if in_window(a, today, days)]
    points = [quadrant_point(a, acts, goals, today) for a in in_period if a.category in TRACKED]

    return Dashboard(
        period=period, period_label="Last 7 days" if period == "week" else "Last 30 days",
        today_label=now.strftime("%A, %d %B %Y"), greeting=greeting(now),
        overall_momentum=round(sum(c.momentum_score for c in categories) / len(categories)),
        overall_trend=overall_trend,
        total_activities=len(in_period),
        pending_count=sum(a.needs_confirmation for a in in_period),
        pending=[activity_view(a, goals, today) for a in acts if a.needs_confirmation],
        uncategorized_count=sum(a.category == Category.UNCATEGORIZED for a in in_period),
        categories=categories, points=points, goals=goals,
        rules=Rules(
            confidence_threshold_pct=round(config.CONFIDENCE_THRESHOLD * 100),
            goal_weight_pct=round(config.GOAL_WEIGHT * 100),
            consistency_weight_pct=round(config.CONSISTENCY_WEIGHT * 100),
            text=[
                f"Momentum = {round(config.GOAL_WEIGHT * 100)}% goal completion + "
                f"{round(config.CONSISTENCY_WEIGHT * 100)}% consistency.",
                "Goal completion = minutes (or money) logged ÷ your target for the period.",
                "Consistency = days with at least one positive activity ÷ days in the period.",
                f"Activities below {round(config.CONFIDENCE_THRESHOLD * 100)}% AI confidence "
                "don't count until you confirm them.",
                "Marker position: further right/left = bigger share of a day's target; "
                "further up/down = more consistent over the last 7 days.",
            ],
        ),
    )
