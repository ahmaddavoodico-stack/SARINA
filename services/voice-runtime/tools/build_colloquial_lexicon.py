#!/usr/bin/env python3
"""Build a small, privacy-minimised Persian colloquial vocabulary report.

Reads only the text/metadata JSON from Neyshekar v6.0. It never opens or
downloads audio, never stores full sentences or speaker identifiers, and does
not change the live ASR hotword list. Output is a human-review candidate list.
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PERSIAN_MAP = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ۀ": "ه", "ة": "ه", "ـ": ""})
TOKEN_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+")
COLLOQUIAL_MARKERS = {
    "میخوام", "می‌خوام", "میخای", "می‌خوای", "میخواد", "می‌خواد",
    "میخوایم", "می‌خوایم", "نمیخوام", "نمی‌خوام", "میتونم", "می‌تونم",
    "میتونی", "می‌تونی", "میتونه", "می‌تونه", "میشه", "می‌شه",
    "نمیشه", "نمی‌شه", "چیکار", "چطوری", "واسه", "اگه", "آره",
    "دیگه", "آخه", "اون", "اینا", "اونا", "همون", "همین", "خب",
    "باشه", "چیه", "کجا", "هرچی", "همه‌ش", "دارم", "داری", "داره",
    "ندارم", "میگم", "می‌گم", "بگم", "خسته‌ای", "خسته‌ام",
}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).translate(PERSIAN_MAP)
    return re.sub(r"\s+", " ", text).strip()


def records_from(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        return [x for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        splits = data.get("splits")
        if isinstance(splits, dict):
            return [x for name in ("train", "validation", "test")
                    for x in splits.get(name, []) if isinstance(x, dict)]
        for key in ("data", "records", "items"):
            if isinstance(data.get(key), list):
                return [x for x in data[key] if isinstance(x, dict)]
    raise ValueError("Unsupported Neyshekar JSON shape; expected a record list or split groups")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path, help="Neyshekar v6.0 dataset.json (metadata only)")
    parser.add_argument("--output", default=Path("colloquial_candidates.json"), type=Path)
    parser.add_argument("--min-count", default=2, type=int)
    args = parser.parse_args()

    data = json.loads(args.input.read_text(encoding="utf-8"))
    records = records_from(data)
    counts: Counter[str] = Counter()
    accepted = 0

    for record in records:
        if record.get("is_correct") is False:
            continue
        text = record.get("text") or record.get("text_content")
        if not isinstance(text, str) or not text.strip():
            continue
        accepted += 1
        tokens = [normalize(t) for t in TOKEN_RE.findall(normalize(text))]
        for token in tokens:
            if token in COLLOQUIAL_MARKERS:
                counts[token] += 1

    entries = [
        {"term": term, "count": count, "review_required": True}
        for term, count in counts.most_common()
        if count >= max(1, args.min_count)
    ]
    output = {
        "source": "Neyshekar v6.0 metadata",
        "source_license": "CC0-1.0",
        "source_doi": "10.5281/zenodo.22223171",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "records_scanned": len(records),
        "records_with_text": accepted,
        "audio_downloaded": False,
        "speaker_ids_retained": False,
        "full_sentences_retained": False,
        "entries": entries,
        "note": "Frequency report only. Review candidates before adding any ASR hotword or TTS pronunciation override."
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Scanned {len(records)} metadata rows; {accepted} with text; wrote {len(entries)} candidates to {args.output}")


if __name__ == "__main__":
    main()
