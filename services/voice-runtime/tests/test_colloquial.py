import json

from app.colloquial import get_persian_asr_hotwords, normalize_persian_asr_transcript
from tools.build_colloquial_lexicon import records_from, normalize


def test_hotwords_are_small_and_persian():
    value = get_persian_asr_hotwords()
    assert value
    assert "می‌خوام" in value
    assert len(value) <= 420


def test_normalize_arabic_persian_variants():
    assert normalize("ميخوام كيك") == "میخوام کیک"


def test_records_support_flat_and_split_exports():
    assert len(records_from([{"text": "سلام"}])) == 1
    assert len(records_from({"splits": {"train": [{"text": "سلام"}], "test": []}})) == 1


def test_asr_cleanup_normalizes_common_spoken_spellings_only():
    value = normalize_persian_asr_transcript("من مي خوام فردا بیام، نمیتونم امروز")
    assert value == "من می‌خوام فردا بیام، نمی‌تونم امروز"


def test_asr_cleanup_preserves_negation_and_agricultural_words():
    value = normalize_persian_asr_transcript("آب رو نده، کود رو بده")
    assert value == "آب رو نده، کود رو بده"


def test_asr_cleanup_does_not_change_other_words_or_numbers():
    value = normalize_persian_asr_transcript("سه تا نخل ۱۵ ساله")
    assert value == "سه تا نخل ۱۵ ساله"
