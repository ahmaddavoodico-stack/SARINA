from app.pronunciation import apply_pronunciation_overrides, normalize_persian_text


def test_colloquial_variants_are_normalized():
    assert apply_pronunciation_overrides("من میخوام و می خوام") == "من می‌خوام و می‌خوام"
    assert apply_pronunciation_overrides("میشه کمکم کنی؟") == "می‌شه کمکم کنی؟"


def test_overrides_respect_word_boundaries():
    assert apply_pronunciation_overrides("میخوامش") == "میخوامش"
    assert apply_pronunciation_overrides("نمیخوام") == "نمی‌خوام"


def test_arabic_persian_character_variants_are_normalized():
    assert normalize_persian_text("كيك ي") == "کیک ی"


def test_custom_override_can_include_vowel_marks():
    entries = ({"written": "خرما", "spoken": "خُرما"},)
    assert apply_pronunciation_overrides("خرما", entries) == "خُرما"


def test_disabled_entries_are_not_applied():
    entries = ({"written": "واژه", "spoken": "وَژه", "enabled": False},)
    assert apply_pronunciation_overrides("واژه", entries) == "واژه"
