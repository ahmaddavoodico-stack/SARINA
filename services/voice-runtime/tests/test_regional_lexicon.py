import json

from app import regional_lexicon
from app.regional_lexicon import get_regional_hotwords, normalize_region
from tools.mine_regional_phrases import mine


def test_region_normalization_is_safe():
    assert normalize_region("Khuzestan") == "khuzestan"
    assert normalize_region("../private") is None
    assert normalize_region(None) is None


def test_empty_region_has_no_unreviewed_hotwords():
    assert get_regional_hotwords("khuzestan") == ()


def test_only_approved_phrases_are_loaded(tmp_path, monkeypatch):
    lexicon = tmp_path / "regional.json"
    lexicon.write_text(json.dumps({
        "regions": {
            "khuzestan": [
                {"phrase": "آب را ول", "status": "approved"},
                {"phrase": "عبارت تأییدنشده", "status": "pending_review"}
            ]
        }
    }, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(regional_lexicon, "_PATH", lexicon)
    regional_lexicon.clear_regional_lexicon_cache()
    try:
        assert get_regional_hotwords("khuzestan") == ("آب را ول",)
    finally:
        regional_lexicon.clear_regional_lexicon_cache()


def test_mining_requires_consent_and_repetition_across_records():
    result = mine([
        {"text": "آب را ول کن آب را ول کن", "region": "khuzestan", "consent": True},
        {"text": "آب را ول کنید", "region": "khuzestan", "consent": True},
        {"text": "این متن نباید وارد شود", "region": "khuzestan", "consent": False},
        {"text": "عبارت بی منطقه", "region": None, "consent": True},
    ])
    phrases = [item["phrase"] for item in result["regions"]["khuzestan"]]
    assert "آب را ول" in phrases
    assert result["records_with_consent"] == 2
    assert result["raw_transcripts_retained"] is False
    assert "این متن نباید وارد شود" not in json.dumps(result, ensure_ascii=False)
