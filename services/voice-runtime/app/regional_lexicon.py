from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Any

_PATH = Path(__file__).with_name("persian_regional_lexicon.json")
_CHAR_MAP = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ـ": ""})
_REGION_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,39}$")


def normalize_region(value: str | None) -> str | None:
    if not isinstance(value, str):
        return None
    region = value.strip().lower().replace(" ", "-")
    return region if _REGION_RE.fullmatch(region) else None


def normalize_term(value: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", value).translate(_CHAR_MAP)).strip()


@lru_cache(maxsize=1)
def _load_approved() -> dict[str, tuple[str, ...]]:
    try:
        raw: Any = json.loads(_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(raw, dict) or not isinstance(raw.get("regions"), dict):
        return {}
    result: dict[str, tuple[str, ...]] = {}
    for region, entries in raw["regions"].items():
        key = normalize_region(region)
        if not key or not isinstance(entries, list):
            continue
        terms = []
        for entry in entries:
            if not isinstance(entry, dict) or entry.get("status") != "approved":
                continue
            term = entry.get("phrase")
            if isinstance(term, str):
                term = normalize_term(term)
                if 1 < len(term) <= 48 and term not in terms:
                    terms.append(term)
        result[key] = tuple(terms[:24])
    return result


def get_regional_hotwords(region: str | None) -> tuple[str, ...]:
    key = normalize_region(region)
    if not key:
        return ()
    return _load_approved().get(key, ())


def clear_regional_lexicon_cache() -> None:
    """Test/admin hook for a process restart after a reviewed lexicon update."""
    _load_approved.cache_clear()
