import json

from app.colloquial import get_persian_asr_hotwords
from tools.build_colloquial_lexicon import records_from, normalize


def test_hotwords_are_small_and_persian():
    value = get_persian_asr_hotwords()
    assert value
    assert "می‌خوام" in value
    assert len(value) <= 420


def test_normalize_arabic_persian_variants():
    assert normalize("ميخوام كيك") == "ميخوام کیک" or normalize("ميخوام كيك") == "میخوام کیک"


def test_records_support_flat_and_split_exports():
    assert len(records_from([{"text": "سلام"}])) == 1
    assert len(records_from({"splits": {"train": [{"text": "سلام"}], "test": []}})) == 1
