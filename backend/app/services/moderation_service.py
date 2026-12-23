import asyncio
import json
import logging
import re
from dataclasses import dataclass

from app.core.config import settings

logger = logging.getLogger(__name__)

# Normalized leetspeak substitution map for catching simple obfuscation.
_LEET_MAP = str.maketrans(
    {
        "0": "o",
        "1": "i",
        "3": "e",
        "4": "a",
        "5": "s",
        "7": "t",
        "@": "a",
        "$": "s",
        "!": "i",
        "*": "",
    }
)

# Deterministic fallback moderation patterns (profanity, slurs, threats, severe abuse).
_BLOCKED_PATTERNS = [
    r"\bf+u+c+k+\w*\b",
    r"\bs+h+i+t+\w*\b",
    r"\bb+i+t+c+h+\w*\b",
    r"\ba+s+s+h+o+l+e+\w*\b",
    r"\bb+a+s+t+a+r+d+\w*\b",
    r"\bm+o+t+h+e+r+f+u+c+k+\w*\b",
    r"\bd+i+c+k+h+e+a+d+\b",
    r"\bc+u+n+t+\w*\b",
    r"\bw+h+o+r+e+\w*\b",
    r"\bs+l+u+t+\w*\b",
    r"\bn+i+g+g+\w*\b",
    r"\bf+a+g+g+o+t+\w*\b",
    r"\br+e+t+a+r+d+\w*\b",
    r"\bidiot\b",
    r"\bmoron\b",
    r"\bstupid\s+(player|umpire|team|idiot|fan)\b",
    r"\bkill\s+(yourself|him|her|them|you)\b",
    r"\bdie\s+(already|bitch|you)\b",
    r"\bgo\s+to\s+hell\b",
    r"\bhate\s+you\b",
    r"\bshut\s+up\b",
    r"\bi\s+will\s+(hurt|kill|beat)\s+you\b",
    r"\bkys\b",
    r"\bf+[\*_\-\.\s]*[u\*]?[\*_\-\.\s]*c+[\*_\-\.\s]*k+\w*\b",
    r"\bs+h+[\*1i]+t+\w*\b",
    r"\bb+[\*1i]+t+c+h+\w*\b",
    r"\bf\s+u\s+c\s+k\b",
]
_COMPILED_PATTERNS = [re.compile(p, re.IGNORECASE) for p in _BLOCKED_PATTERNS]


@dataclass
class ModerationResult:
    allowed: bool
    reason: str | None = None
    provider: str = "fallback"


def _normalize_text(text: str) -> str:
    lowered = text.lower()
    collapsed = re.sub(r"[\.\-_]+", "", lowered)
    return collapsed.translate(_LEET_MAP)


def fallback_moderate(text: str) -> ModerationResult:
    """Safe deterministic moderation check used always and when Gemini is unavailable."""
    raw = text.strip()
    if not raw:
        return ModerationResult(allowed=False, reason="Message cannot be empty.", provider="fallback")

    normalized = _normalize_text(raw)
    for pattern in _COMPILED_PATTERNS:
        if pattern.search(raw) or pattern.search(normalized):
            return ModerationResult(
                allowed=False,
                reason="Message contains abusive, hateful, or inappropriate language.",
                provider="fallback",
            )

    # Reject obvious obfuscated profanity like "f***" or "s***"
    if re.search(r"\b[fFsSbBcC]\*{2,}\b", raw):
        return ModerationResult(
            allowed=False,
            reason="Message contains inappropriate language.",
            provider="fallback",
        )

    # Reject extreme repetitive spam characters (e.g., 15+ repeated chars)
    if re.search(r"(.)\1{14,}", raw):
        return ModerationResult(
            allowed=False,
            reason="Message appears to be spam.",
            provider="fallback",
        )

    return ModerationResult(allowed=True, reason=None, provider="fallback")


def _extract_json_object(raw_text: str) -> dict | None:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


def _call_gemini_moderation(text: str) -> ModerationResult | None:
    if not settings.GEMINI_API_KEY.strip():
        return None
    from google import genai
    from google.genai import types

    prompt = (
        "You are a strict live cricket match chat moderator. "
        "Classify the user chat message below as allowed or blocked. "
        "Block profanity, insults, slurs, harassment, threats, hate speech, sexual content, "
        "or abusive attacks against players, umpires, or fans. "
        "Friendly sports banter and normal reactions like 'What a great shot!', 'Unlucky wicket', "
        "'Come on India!' MUST be allowed. "
        'Respond ONLY with JSON: {"allowed": true or false, "reason": "short reason or null"}.\n\n'
        f"Message: {json.dumps(text)}"
    )
    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.0, max_output_tokens=100),
    )
    parsed = _extract_json_object(response.text or "")
    if parsed is None or "allowed" not in parsed:
        return None
    allowed = bool(parsed["allowed"])
    reason = str(parsed.get("reason") or "Message violates community guidelines.") if not allowed else None
    return ModerationResult(allowed=allowed, reason=reason, provider="gemini")


async def moderate_message(text: str) -> ModerationResult:
    """
    Moderate chat text using deterministic safety filter + Gemini AI when configured.
    If Gemini is unavailable or errors out, safely rely on the deterministic filter.
    """
    # Always run deterministic safety filter first so abusive text is never silently accepted.
    local_result = fallback_moderate(text)
    if not local_result.allowed:
        return local_result

    if not settings.GEMINI_API_KEY.strip():
        return local_result

    try:
        ai_result = await asyncio.wait_for(
            asyncio.to_thread(_call_gemini_moderation, text),
            timeout=settings.GEMINI_TIMEOUT_SECONDS,
        )
        if ai_result is not None:
            return ai_result
    except Exception as exc:
        logger.warning("Gemini moderation failed, falling back to safe local filter: %s", exc)

    return local_result
