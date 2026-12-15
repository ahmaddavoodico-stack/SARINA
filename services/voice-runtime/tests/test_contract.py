from pathlib import Path
from types import ModuleType, SimpleNamespace
import sys
import wave

import app.main as voice_runtime
from app.main import APP_VERSION, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, MAX_TEXT_CHARS, app


def test_service_contract_is_versioned_and_bounded():
    assert APP_VERSION
    assert MAX_AUDIO_BYTES <= 25 * 1024 * 1024
    assert 1 <= MAX_AUDIO_SECONDS <= 180
    assert 100 <= MAX_TEXT_CHARS <= 10000


def test_only_health_and_versioned_voice_routes_are_exposed():
    routes = {(method, route.path) for route in app.routes for method in (getattr(route, "methods", None) or set())}
    assert ("GET", "/healthz") in routes
    assert ("POST", "/v1/transcribe") in routes
    assert ("POST", "/v1/synthesize") in routes
    assert not any(path.startswith("/admin") for _, path in routes)


def test_health_reports_local_vendored_engines_and_voice_slots():
    import asyncio

    result = asyncio.run(voice_runtime.health())
    assert result["whisper_languages"] == ["fa", "ar", "auto"]
    assert result["arabic_piper_model_configured"] is False
    assert result["persian_female_voice"].startswith("Parisa")
    assert result["whisper_model_source"] == "local-vendored-code-and-local-weights"
    assert result["text_to_speech"] == "tiny-ava (Persian female Parisa) + Piper (Arabic)"


def test_vendored_upstream_source_and_licenses_are_present():
    root = Path(__file__).resolve().parents[3]
    required = [
        "vendor/faster_whisper/transcribe.py",
        "vendor/faster_whisper/tokenizer.py",
        "vendor/faster_whisper/LICENSE",
        "vendor/piper/voice.py",
        "vendor/piper/phonemize_espeak.py",
        "vendor/piper/COPYING",
        "vendor/VOICE_ENGINE_NOTICES.md",
    ]
    assert all((root / path).is_file() for path in required)


def test_whisper_uses_multilingual_mode_and_language_hint(monkeypatch):
    fake_info = SimpleNamespace(language="ar", language_probability=0.98, duration=2.5)
    fake_segment = SimpleNamespace(text="مرحبا")

    class FakeModel:
        def transcribe(self, path, **kwargs):
            self.kwargs = kwargs
            return iter([fake_segment]), fake_info

    model = FakeModel()
    monkeypatch.setattr(voice_runtime, "_get_whisper_model", lambda: model)

    result = voice_runtime._transcribe_file("/tmp/sample.wav", "ar")

    assert model.kwargs["language"] == "ar"
    assert model.kwargs["multilingual"] is True
    assert model.kwargs["vad_filter"] is False
    assert result["language"] == "ar"
    assert result["transcript"] == "مرحبا"


def test_piper_uses_vendored_runner_and_selected_local_voice(monkeypatch, tmp_path):
    model_path = tmp_path / "ar_JO-kareem-medium.onnx"
    model_path.write_bytes(b"model")
    output_path = tmp_path / "speech.wav"
    calls = {}

    def fake_run(command, **kwargs):
        calls["command"] = command
        calls["input"] = kwargs["input"]
        assert voice_runtime.PIPER_CLI_PATH.is_file()
        model_index = command.index("--model") + 1
        output_index = command.index("--output_file") + 1
        assert command[model_index] == str(model_path)
        with wave.open(command[output_index], "wb") as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(22050)
            wav_file.writeframes(bytes(128))
        return SimpleNamespace(returncode=0, stderr="", stdout="")

    monkeypatch.setattr(voice_runtime.subprocess, "run", fake_run)
    voice_runtime._synthesize_file("مرحبا", str(output_path), model_path)

    assert calls["input"] == "مرحبا"
    assert str(voice_runtime.PIPER_CLI_PATH) in calls["command"]
    with wave.open(str(output_path), "rb") as wav_file:
        assert wav_file.getnframes() == 64



def test_voice_routes_keep_user_authentication_and_internal_synthesis_scope():
    # Transcription remains strictly user-session authenticated. Synthesis also
    # accepts the separate server-only secret for the one-time shared welcome asset.
    from inspect import signature

    synth_user = signature(voice_runtime.synthesize).parameters["user"]
    transcribe_user = signature(voice_runtime.transcribe).parameters["user"]
    assert synth_user.default.dependency is voice_runtime.require_synthesis_user
    assert transcribe_user.default.dependency is voice_runtime.require_authenticated_user


def test_internal_voice_secret_is_accepted_only_by_synthesis_dependency(monkeypatch):
    import asyncio

    secret = "test-only-internal-secret-with-at-least-32-chars"
    monkeypatch.setenv("SARINA_VOICE_INTERNAL_SECRET", secret)
    user = asyncio.run(voice_runtime.require_synthesis_user(None, secret))
    assert user == {"id": "sarina-internal-welcome"}


def test_tiny_ava_phoneme_encoding_adds_boundaries_and_ezafe():
    from app.main import _tiny_ava_phonemes

    symbols = [
        "<pad>", "<bos>", "<eos>", "<sp>", "<unk>", "،", ".", "؟", "!", "؛", ":", "«", "»", "(", ")", "—", "…",
        "p", "b", "t", "d", "k", "ɡ", "q", "ʔ", "f", "v", "s", "z", "ʃ", "ʒ", "x", "h", "tʃ", "dʒ", "m", "n", "l", "r", "j",
        "a", "e", "o", "i", "u", "ɑ",
    ]
    token_ids, stress = _tiny_ava_phonemes("sAlAm-e", {"symbols": symbols})

    assert token_ids[0] == symbols.index("<bos>")
    assert token_ids[-1] == symbols.index("<eos>")
    assert len(token_ids) == len(stress)
    assert 2 in stress  # Explicit Persian ezafe marker.
