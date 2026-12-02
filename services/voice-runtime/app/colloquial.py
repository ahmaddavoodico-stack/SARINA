from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from app.regional_lexicon import get_regional_hotwords

_HOTWORDS_PATH = Path(__file__).with_name("persian_asr_hotwords.json")
_MAX_HOTWORDS = 36
_MAX_PROMPT_CHARS = 420


@lru_cache(maxsize=16)
def get_persian_asr_hotwords(region: str | None = None) -> str | None:
    """Return a bounded local phrase hint; regional entries must be approved."""
    try:
        values = json.loads(_HOTWORDS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        values = []

    if not isinstance(values, list):
        values = []

    # Put explicitly selected region terms first; global colloquial hints follow.
    candidates = list(get_regional_hotwords(region)) + values
    phrases: list[str] = []
    total_chars = 0
    for value in candidates:
        if not isinstance(value, str):
            continue
        phrase = " ".join(value.split()).strip(" ،,؛;")
        if not phrase or len(phrase) > 48 or phrase in phrases:
            continue
        extra = len(phrase) + (2 if phrases else 0)
        if len(phrases) >= _MAX_HOTWORDS or total_chars + extra > _MAX_PROMPT_CHARS:
            break
        phrases.append(phrase)
        total_chars += extra

    return "، ".join(phrases) if phrases else None
