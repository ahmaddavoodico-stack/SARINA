from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from app.regional_lexicon import get_regional_hotwords

_HOTWORDS_PATH = Path(__file__).with_name("persian_asr_hotwords.json")
_MAX_HOTWORDS = 36
_MAX_PROMPT_CHARS = 420

# Orthographic-only variants commonly produced by Persian speech recognition.
# These rules join/simplify spelling; they never add, remove, or reinterpret words.
_PERSIAN_CHAR_MAP = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ۀ": "هٔ"})
_SAFE_SPOKEN_FORMS = (
    ("نمی خواهم", "نمی‌خوام"),
    ("نمیخوام", "نمی‌خوام"),
    ("نمی خوام", "نمی‌خوام"),
    ("می خواهم", "می‌خوام"),
    ("میخوام", "می‌خوام"),
    ("می خوام", "می‌خوام"),
    ("نمی توانم", "نمی‌تونم"),
    ("نمیتونم", "نمی‌تونم"),
    ("نمی تونم", "نمی‌تونم"),
    ("می توانم", "می‌تونم"),
    ("میتونم", "می‌تونم"),
    ("می تونم", "می‌تونم"),
    ("نمی شود", "نمی‌شه"),
    ("نمیشه", "نمی‌شه"),
    ("نمی شه", "نمی‌شه"),
    ("می شود", "می‌شه"),
    ("میشه", "می‌شه"),
    ("می شه", "می‌شه"),
)
_SAFE_SPOKEN_PATTERN = re.compile(
    r"(?<![\\w])(" + "|".join(re.escape(source) for source, _ in _SAFE_SPOKEN_FORMS) + r")(?![\\w])"
)
_SAFE_SPOKEN_MAP = dict(_SAFE_SPOKEN_FORMS)


def normalize_persian_asr_transcript(text: str) -> str:
    """Apply conservative orthographic cleanup without guessing the speaker's meaning."""
    value = unicodedata.normalize("NFC", text).translate(_PERSIAN_CHAR_MAP)
    value = value.replace("\u0640", "").replace("\u200e", "").replace("\u200f", "")
    value = re.sub(r"[ \\t]+", " ", value)
    value = re.sub(r"\\s+([،؛؟,.!?])", r"\\1", value)
    value = _SAFE_SPOKEN_PATTERN.sub(lambda match: _SAFE_SPOKEN_MAP[match.group(0)], value)
    return value.strip()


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
