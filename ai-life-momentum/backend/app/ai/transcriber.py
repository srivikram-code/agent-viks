"""Audio -> text with the Google GenAI SDK (google-genai).

Transcription is a single call with no prompt variables or structured output,
so it uses the official SDK directly instead of a LangChain chain.
"""

from functools import cache

from google import genai
from google.genai import types

from app import config
from app.ai.classifier import GeminiNotConfigured
from app.prompts import load_prompt


@cache
def _client() -> genai.Client:
    if not config.gemini_configured():
        raise GeminiNotConfigured("GOOGLE_API_KEY is not set in backend/.env")
    return genai.Client(api_key=config.GOOGLE_API_KEY)


def transcribe(audio: bytes, mime_type: str) -> str:
    mime = (mime_type or "audio/webm").split(";")[0].strip().lower()
    response = _client().models.generate_content(
        model=config.GEMINI_MODEL,
        contents=[types.Part.from_bytes(data=audio, mime_type=mime), load_prompt("transcribe_audio")],
        config=types.GenerateContentConfig(temperature=0),
    )
    return (response.text or "").strip()
