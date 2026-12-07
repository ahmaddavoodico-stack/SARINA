#!/usr/bin/env python3
"""Mine privacy-minimised regional phrase candidates from consented transcript exports.

Input JSON: a list of records with text, region, and consent=true.
Only repeated 2-4 word phrases are emitted. No transcript, user ID, speaker ID,
audio, contact detail, or exact timestamp is copied to the output. Candidates
are NOT live ASR hints: a human reviewer must validate meaning and dialect.
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any

TOKEN_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+")
REGION_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,39}$")
CHAR_MAP = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ـ": ""})


def normalize(value: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", value).translate(CHAR_MAP)).strip()


def mine(records: Any, min_count: int = 2) -> dict[str, Any]:
    if not isinstance(records, list):
        raise ValueError("Input must be a JSON list of transcript records")
    counts: dict[str, Counter[str]] = {}
    consented = 0
    for record in records:
        if not isinstance(record, dict) or record.get("consent") is not True:
            continue
        region_value = record.get("region", "")
        region = normalize(region_value).lower().replace(" ", "-") if isinstance(region_value, str) else ""
        text = record.get("text")
        if not REGION_RE.fullmatch(region) or not isinstance(text, str) or not text.strip():
            continue
        consented += 1
        tokens = [normalize(token) for token in TOKEN_RE.findall(normalize(text))]
        bucket = counts.setdefault(region, Counter())
        record_phrases = set()
        for size in (2, 3, 4):
            for start in range(max(0, len(tokens) - size + 1)):
                phrase = " ".join(tokens[start:start + size])
                if len(phrase) <= 48:
                    record_phrases.add(phrase)
        bucket.update(record_phrases)

    regions = {}
    for region, counter in sorted(counts.items()):
        regions[region] = [
            {"phrase": phrase, "count": count, "status": "pending_review"}
            for phrase, count in counter.most_common(500)
            if count >= max(2, min_count)
        ]
    return {
        "schema_version": 1,
        "source": "consented_conversation_transcript_export",
        "records_with_consent": consented,
        "raw_transcripts_retained": False,
        "speaker_identifiers_retained": False,
        "audio_processed": False,
        "regions": regions,
        "review_note": "Frequency is not proof of dialect or meaning. Review each phrase with a local speaker and agricultural context before approval."
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", default=Path("regional_phrase_candidates.json"), type=Path)
    parser.add_argument("--min-count", default=2, type=int)
    args = parser.parse_args()
    source = json.loads(args.input.read_text(encoding="utf-8"))
    result = mine(source, args.min_count)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Processed {result['records_with_consent']} consented records; wrote regional review candidates to {args.output}")


if __name__ == "__main__":
    main()
