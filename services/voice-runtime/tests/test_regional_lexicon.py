import json

from app.regional_lexicon import get_regional_hotwords, normalize_region
from tools.mine_regional_phrases import mine


def test_region_normalization_is_safe():
    assert normalize_region("Khuzestan") == "khuzestan"
    assert normalize_region("../private") is None


def test_only_approved_phrases_are_loaded():
    assert get_regional_hotwords("khuzestan") == ()


def test_mining_requires_explicit_consent_and_region():
    result = mine([
        {"text": "آب را ول کن آب را ول کن", "region": "khuzestan", "consent": True},
        {"text": "این متن نباید وارد شود", "region": "khuzestan", "consent": False},
        {"text": "عبارت بی منطقه", "consent": True},
    ])
    phrases = [item["phrase"] for item in result["regions"]["khuzestan"]]
    assert "آب را ول" in phrases
    assert result["records_with_consent"] == 1
    assert result["raw_transcripts_retained"] is False
    assert "این متن نباید وارد شود" not in json.dumps(result, ensure_ascii=False)
