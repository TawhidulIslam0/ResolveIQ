import json
import logging

import httpx
from pydantic import BaseModel, ConfigDict

from app.core.config import settings
from app.models.incident import Severity

logger = logging.getLogger("resolveiq.ai")


class _AnalysisResult(BaseModel):
    category: str
    summary: str
    possible_causes: list[str]
    investigation_steps: list[str]
    recommended_severity: Severity
    model_config = ConfigDict(extra="forbid")

async def analyze_incident(title: str, description: str, severity: str) -> dict:
    """Provider-neutral incident analysis. Falls back safely when no provider is configured."""
    prompt = (
        "You are an SRE incident assistant. Analyze the incident and return concise JSON with keys "
        "category, summary, possible_causes (array), investigation_steps (array), recommended_severity. "
        "Do not claim certainty; distinguish evidence from hypotheses.\n"
        f"Title: {title}\nDescription: {description}\nCurrent severity: {severity}"
    )
    provider = settings.ai_provider.lower()
    try:
        if provider == "gemini" and settings.gemini_api_key:
            return await _gemini(prompt)
        if provider == "huggingface" and settings.hf_token:
            return await _huggingface(prompt)
    except Exception as exc:
        logger.exception("AI provider request or response validation failed")
        return {
            "provider": provider,
            "mode": "fallback",
            "warning": f"AI provider unavailable: {type(exc).__name__}",
            **_fallback(title, description, severity),
        }
    if provider not in {"", "none"}:
        return {
            "provider": provider,
            "mode": "fallback",
            "warning": "AI provider credentials are not configured",
            **_fallback(title, description, severity),
        }
    return {"provider": "rules", "mode": "fallback", **_fallback(title, description, severity)}

async def _gemini(prompt: str) -> dict:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.ai_model}:generateContent"
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(url, params={"key": settings.gemini_api_key}, json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json"}})
        response.raise_for_status()
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
    return {"provider": "gemini", "mode": "ai", **_parse_analysis(text)}

async def _huggingface(prompt: str) -> dict:
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post(
            f"{settings.hf_base_url.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {settings.hf_token}"},
            json={"model": settings.hf_model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2}
        )
        response.raise_for_status()
        text = response.json()["choices"][0]["message"]["content"]
    return {"provider": "huggingface", "mode": "ai", **_parse_analysis(text)}


def _parse_analysis(response_text: str) -> dict[str, object]:
    cleaned = response_text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    return _AnalysisResult.model_validate(json.loads(cleaned)).model_dump()

def _fallback(title: str, description: str, severity: str) -> dict:
    text = f"{title} {description}".lower()
    if any(word in text for word in ("payment", "checkout", "transaction")):
        category = "payments"
    elif any(word in text for word in ("database", "postgres", "sql", "connection pool")):
        category = "database"
    elif any(word in text for word in ("latency", "timeout", "slow")):
        category = "performance"
    elif any(word in text for word in ("auth", "login", "token", "permission")):
        category = "authentication"
    else:
        category = "general"
    return {
        "category": category,
        "summary": "Rule-based assessment generated because no AI provider is configured or available.",
        "possible_causes": ["Insufficient telemetry to establish a root cause. Review recent deployments, dependencies, and service logs."],
        "investigation_steps": ["Check service health and recent deployments.", "Correlate timestamps with logs and related alerts.", "Review upstream and downstream dependencies."],
        "recommended_severity": severity
    }
