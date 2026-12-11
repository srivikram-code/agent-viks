"""Unit tests for the deterministic rules (no Gemini involved)."""

from datetime import datetime, timedelta

from app import config
from app.scoring import build_dashboard, impact_score, quadrant_point
from app.schemas import Activity, Category, Goals, Impact

NOW = datetime(2026, 12, 11, 18, 0, tzinfo=config.APP_TIMEZONE)
GOALS = Goals(savings_weekly_amount=7000, career_weekly_minutes=70, health_weekly_minutes=70,
              family_weekly_minutes=70)


def act(cat, minutes=None, amount=None, days_ago=0, confidence=0.95, impact=Impact.POSITIVE, i=0):
    d = NOW - timedelta(days=days_ago)
    return Activity(
        id=f"a{cat.value}{days_ago}{i}", message_id="m", day=d.date(), created_at=d, input_mode="text",
        description="x", category=cat, confidence=confidence, impact=impact,
        duration_minutes=minutes, amount=amount, currency="INR" if amount else None, reason="r",
        needs_confirmation=confidence < config.CONFIDENCE_THRESHOLD,
    )


def test_impact_score_is_share_of_daily_target():
    assert impact_score(act(Category.CAREER_BUILDING, minutes=5), GOALS) == 0.5       # 5 / (70/7)
    assert impact_score(act(Category.SAVINGS, amount=5000), GOALS) == 1.0             # capped
    assert impact_score(act(Category.HEALTHY_LIFE), GOALS) == config.UNKNOWN_METRIC_IMPACT
    assert impact_score(act(Category.SAVINGS, amount=500, impact=Impact.NEGATIVE), GOALS) == 0


def test_dashboard_week_totals_and_momentum():
    acts = [act(Category.CAREER_BUILDING, minutes=35, days_ago=d) for d in range(2)]  # 70 of 70 min, 2/7 days
    dash = build_dashboard(acts, GOALS, "week", NOW)
    career = next(c for c in dash.categories if c.category == Category.CAREER_BUILDING)
    assert career.goal_completion_pct == 100
    assert career.consistency_pct == 29
    assert career.momentum_score == round(100 * (0.6 * 1 + 0.4 * 2 / 7))
    assert career.activity_count == 2
    assert dash.overall_momentum == round(career.momentum_score / 4)


def test_unconfirmed_activities_do_not_count():
    dash = build_dashboard([act(Category.FAMILY_TIME, minutes=600, confidence=0.5)], GOALS, "week", NOW)
    fam = next(c for c in dash.categories if c.category == Category.FAMILY_TIME)
    assert fam.goal_completion_pct == 0 and fam.pending_count == 1 and dash.pending_count == 1


def test_old_activities_fall_out_of_week_but_not_month():
    acts = [act(Category.SAVINGS, amount=1000, days_ago=20)]
    assert build_dashboard(acts, GOALS, "week", NOW).total_activities == 0
    assert build_dashboard(acts, GOALS, "month", NOW).total_activities == 1


def test_quadrant_points_land_in_their_quadrant():
    acts = [act(c, minutes=10, amount=1000) for c in
            (Category.CAREER_BUILDING, Category.SAVINGS, Category.HEALTHY_LIFE, Category.FAMILY_TIME)]
    pts = {a.category: quadrant_point(a, acts, GOALS, NOW.date()) for a in acts}
    assert pts[Category.CAREER_BUILDING].x < 0.5 and pts[Category.CAREER_BUILDING].y < 0.5
    assert pts[Category.SAVINGS].x > 0.5 and pts[Category.SAVINGS].y < 0.5
    assert pts[Category.HEALTHY_LIFE].x < 0.5 and pts[Category.HEALTHY_LIFE].y > 0.5
    assert pts[Category.FAMILY_TIME].x > 0.5 and pts[Category.FAMILY_TIME].y > 0.5
    assert all(0 <= p.x <= 1 and 0 <= p.y <= 1 for p in pts.values())
