"""LangChain piece: prompt template -> Gemini -> validated Pydantic object."""

from functools import cache

from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import Runnable
from langchain_google_genai import ChatGoogleGenerativeAI

from app import config
from app.prompts import load_prompt
from app.schemas import ClassificationResult


class GeminiNotConfigured(RuntimeError):
    pass


@cache
def classify_chain() -> Runnable:
    """Built on first use so the app can start (and report 503) without a key."""
    if not config.gemini_configured():
        raise GeminiNotConfigured("GOOGLE_API_KEY is not set in backend/.env")
    llm = ChatGoogleGenerativeAI(
        model=config.GEMINI_MODEL, api_key=config.GOOGLE_API_KEY, temperature=0, max_retries=2,
    )
    prompt = ChatPromptTemplate.from_messages([
        ("system", load_prompt("classify_activities")),
        ("human", "{user_input}"),
    ])
    # with_structured_output sends the ClassificationResult JSON schema to Gemini
    # and parses + validates the reply. A malformed reply raises instead of slipping through.
    return prompt | llm.with_structured_output(ClassificationResult)


def classify(user_input: str, today: str, recent_activities: str) -> ClassificationResult:
    return classify_chain().invoke(
        {"user_input": user_input, "today": today, "recent_activities": recent_activities}
    )
