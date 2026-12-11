"""End-to-end tests through the real LangGraph + Gemini. Skipped without GOOGLE_API_KEY."""

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.memory import memory

pytestmark = pytest.mark.skipif(not config.gemini_configured(), reason="needs GOOGLE_API_KEY")
client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_memory():
    memory.reset()
    yield
    memory.reset()


def test_multi_activity_message_is_split_and_saved():
    r = client.post("/api/activities/text", json={
        "text": "I spent 30 minutes learning LangGraph, saved 2000 rupees and spent two hours playing with my family."})
    assert r.status_code == 200
    acts = r.json()["assistant_message"]["activities"]
    assert {a["category"] for a in acts} == {"CAREER_BUILDING", "SAVINGS", "FAMILY_TIME"}
    assert len(memory.list_activities()) == 3
    # picked up again from static memory
    assert len(client.get("/api/state").json()["dashboard"]["points"]) == 3


def test_no_numbers_are_invented():
    r = client.post("/api/activities/text", json={"text": "I went for a run and called my mom."})
    for a in r.json()["assistant_message"]["activities"]:
        assert a["metric_label"] is None


def test_non_activity_routes_to_empty():
    r = client.post("/api/activities/text", json={"text": "hello, how are you?"})
    assert r.json()["assistant_message"]["status"] == "empty"
    assert memory.list_activities() == []


def test_blank_input_never_reaches_gemini():
    r = client.post("/api/activities/text", json={"text": "   "})
    assert r.json()["assistant_message"]["status"] == "invalid"
