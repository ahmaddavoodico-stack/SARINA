from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

_HOTWORDS_PATH = Path(__file__).with_name("persian_asr_hotwords.json")
_MAX_HOTWORDS = 36
_MAX_PROMPT_CHARS = 420


@lru_cache(maxsize=1)
def get_persian_asr_hotwords() -> str | None:
    """Return a tiny, local Persian phrase hint for Whisper; never loads audio/data."""
    try:
        values = json.loads(_HOTWORDS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None

    if not isinstance(values, list):
        return None

    phrases: list[str] = []
    total_chars = 0
    for value in values:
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
