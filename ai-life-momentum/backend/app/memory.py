"""Static (in-process) memory. This replaces a database for this version.

- One `memory` object lives for as long as the Python process runs.
- Every request reads and writes the same object, so old data is picked up
  on the next request and when the UI reloads.
- Restarting uvicorn (including --reload after a code change) clears it.
- Run a single process (no --workers N): each worker would have its own memory.
"""

import threading
import uuid

from app.schemas import Activity, Category, ChatMessage, Goals


def new_id() -> str:
    return uuid.uuid4().hex[:12]


class MemoryStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._activities: dict[str, Activity] = {}
        self._messages: list[ChatMessage] = []
        self._goals = Goals()

    # activities
    def add_activities(self, items: list[Activity]) -> None:
        with self._lock:
            for a in items:
                self._activities[a.id] = a

    def list_activities(self) -> list[Activity]:
        with self._lock:
            return sorted(self._activities.values(), key=lambda a: a.created_at)

    def get_activity(self, activity_id: str) -> Activity | None:
        with self._lock:
            return self._activities.get(activity_id)

    def update_activity(self, activity_id: str, category: Category | None, confirm: bool) -> Activity | None:
        with self._lock:
            a = self._activities.get(activity_id)
            if a is None:
                return None
            changes: dict = {}
            if category is not None and category != a.category:
                changes["category"] = category
                changes["reason"] = "Category set by you."
            if category is not None or confirm:
                changes["needs_confirmation"] = (category or a.category) == Category.UNCATEGORIZED
            a = a.model_copy(update=changes)
            self._activities[activity_id] = a
            return a

    def delete_activity(self, activity_id: str) -> bool:
        with self._lock:
            return self._activities.pop(activity_id, None) is not None

    # chat history
    def add_message(self, message: ChatMessage) -> None:
        with self._lock:
            self._messages.append(message)

    def list_messages(self) -> list[ChatMessage]:
        with self._lock:
            return list(self._messages)

    # goals
    def get_goals(self) -> Goals:
        with self._lock:
            return self._goals

    def set_goals(self, goals: Goals) -> None:
        with self._lock:
            self._goals = goals

    def reset(self) -> None:
        with self._lock:
            self._activities.clear()
            self._messages.clear()
            self._goals = Goals()


memory = MemoryStore()
