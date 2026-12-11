"""Wire the nodes into a LangGraph StateGraph.

START -> load_memory -> validate_input --ok--> classify_activities --ok--> check_confidence
      -> save_to_memory -> calculate_progress -> build_response -> END
Any 'stop' route jumps straight to build_response.
"""

from functools import cache

from langgraph.graph import END, START, StateGraph

from app import config
from app.graph import nodes
from app.graph.state import ActivityState
from app.schemas import InputMode, Period


def route_after_validation(state: ActivityState) -> str:
    return "ok" if state.get("status") == "ok" else "stop"


def route_after_classification(state: ActivityState) -> str:
    return "ok" if state.get("status") == "ok" else "stop"


@cache
def build_graph():
    g = StateGraph(ActivityState)
    g.add_node("load_memory", nodes.load_memory)
    g.add_node("validate_input", nodes.validate_input)
    g.add_node("classify_activities", nodes.classify_activities)
    g.add_node("check_confidence", nodes.check_confidence)
    g.add_node("save_to_memory", nodes.save_to_memory)
    g.add_node("calculate_progress", nodes.calculate_progress)
    g.add_node("build_response", nodes.build_response)

    g.add_edge(START, "load_memory")
    g.add_edge("load_memory", "validate_input")
    g.add_conditional_edges("validate_input", route_after_validation,
                            {"ok": "classify_activities", "stop": "build_response"})
    g.add_conditional_edges("classify_activities", route_after_classification,
                            {"ok": "check_confidence", "stop": "build_response"})
    g.add_edge("check_confidence", "save_to_memory")
    g.add_edge("save_to_memory", "calculate_progress")
    g.add_edge("calculate_progress", "build_response")
    g.add_edge("build_response", END)
    return g.compile()


def run(text: str, input_mode: InputMode = "text", period: Period = "week") -> ActivityState:
    """One independent graph run per request."""
    return build_graph().invoke(
        {"raw_text": text, "input_mode": input_mode, "period": period, "now": config.now()}
    )
