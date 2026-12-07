from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Any

_DICTIONARY_PATH = Path(__file__).with_name("pronunciation_overrides.json")
_PERSIAN_CHAR_MAP = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ـ": ""})


def normalize_persian_text(text: str) -> str:
    """Normalize common Arabic/Persian character variants without changing wording."""
    return unicodedata.normalize("NFC", text).translate(_PERSIAN_CHAR_MAP)


@lru_cache(maxsize=1)
def _load_entries() -> tuple[dict[str, str], ...]:
    try:
        raw: Any = json.loads(_DICTIONARY_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return ()
    if not isinstance(raw, list):
        return ()

    entries: list[dict[str, str]] = []
    for item in raw:
        if not isinstance(item, dict) or item.get("enabled") is not True:
            continue
        written = item.get("written")
        spoken = item.get("spoken")
        if isinstance(written, str) and written.strip() and isinstance(spoken, str) and spoken.strip():
            entries.append({"written": normalize_persian_text(written), "spoken": normalize_persian_text(spoken)})
    entries.sort(key=lambda item: len(item["written"]), reverse=True)
    return tuple(entries)


def apply_pronunciation_overrides(text: str, entries: tuple[dict[str, str], ...] | None = None) -> str:
    """Apply exact, word-bounded overrides before the Persian G2P frontend.

    The spoken value is replacement Persian text (optionally with vowel marks), not IPA.
    The existing Parisa G2P and synthesis models remain responsible for phonemization/audio.
    """
    normalized = normalize_persian_text(text)
    selected = entries if entries is not None else _load_entries()
    if not selected:
        return normalized

    valid = [
        item for item in selected
        if isinstance(item, dict)
        and isinstance(item.get("written"), str)
        and item["written"]
        and isinstance(item.get("spoken"), str)
        and item.get("enabled") is not False
    ]
    if not valid:
        return normalized

    # One combined pass prevents a replacement from being re-processed by another entry.
    ordered = sorted(valid, key=lambda item: len(item["written"]), reverse=True)
    alternatives = "|".join(re.escape(item["written"]) for item in ordered)
    replacements = {item["written"]: item["spoken"] for item in ordered}
    pattern = re.compile(r"(?<!\w)(?:" + alternatives + r")(?!\w)")

    return pattern.sub(lambda match: replacements[match.group(0)], normalized)
