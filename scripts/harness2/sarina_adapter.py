from __future__ import annotations

import json
import os
import shutil
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from harness2.core.proposer import Proposer, ProposerError, Reply
from harness2.core.spec import BenchPrompts, BenchSpec, ChannelSpec
from harness2.substrate.opencode import OpencodeSubstrate

ROOT = Path(__file__).resolve().parents[2]
CASE_ROOT = ROOT / "tests" / "sarina" / "harness2" / "cases"
BASE_HARNESS = ROOT / "scripts" / "harness2" / "base_harness"
ALLOWED_HARNESS_FILES = {
    "systemprompt.md",
    "guardrails.md",
    "LongTermMEMORY.md",
    "tool_descriptions/tool_guidance.md",
}
MAX_CALLS = int(os.environ.get("SARINA_HARNESS2_MAX_PROVIDER_CALLS", "24"))


class CallBudget:
    def __init__(self, maximum: int = MAX_CALLS):
        self.maximum = maximum
        self.calls = 0
        self.prompt_tokens = 0
        self.completion_tokens = 0

    def take(self) -> None:
        if self.calls >= self.maximum:
            raise RuntimeError("SARINA_HARNESS2_CALL_BUDGET_EXCEEDED")
        self.calls += 1


def adapter_url() -> str:
    value = os.environ.get("SARINA_HARNESS2_ADAPTER_URL", "").strip()
    if not value:
        raise RuntimeError("SARINA_HARNESS2_ADAPTER_URL_REQUIRED")
    return value


def adapter_headers() -> dict[str, str]:
    jwt = os.environ.get("SARINA_HARNESS2_ADMIN_JWT", "").strip()
    publishable = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()
    if not jwt or not publishable:
        raise RuntimeError("SARINA_HARNESS2_ADMIN_JWT_AND_SUPABASE_PUBLISHABLE_KEY_REQUIRED")
    return {
        "Authorization": "Bearer " + jwt,
        "apikey": publishable,
        "Content-Type": "application/json",
    }


def post_adapter(payload: dict[str, Any], budget: CallBudget) -> dict[str, Any]:
    budget.take()
    request = urllib.request.Request(
        adapter_url(),
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=adapter_headers(),
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            raw = response.read(200_000)
    except urllib.error.HTTPError as exc:
        # Never print the response body: it may contain task or provider data.
        raise RuntimeError(f"SARINA_HARNESS2_ADAPTER_HTTP_{exc.code}") from None
    except Exception as exc:
        raise RuntimeError(f"SARINA_HARNESS2_ADAPTER_TRANSPORT_{type(exc).__name__}") from None
    try:
        data = json.loads(raw.decode("utf-8"))
    except Exception:
        raise RuntimeError("SARINA_HARNESS2_ADAPTER_INVALID_JSON") from None
    if not isinstance(data, dict) or data.get("ok") is not True:
        code = data.get("code", "UNKNOWN") if isinstance(data, dict) else "UNKNOWN"
        raise RuntimeError("SARINA_HARNESS2_ADAPTER_REJECTED_" + str(code)[:80])
    usage = data.get("usage") or {}
    if isinstance(usage, dict):
        budget.prompt_tokens += int(usage.get("prompt_tokens") or 0)
        budget.completion_tokens += int(usage.get("completion_tokens") or 0)
    return data


def read_cases() -> dict[str, dict[str, Any]]:
    cases: dict[str, dict[str, Any]] = {}
    for path in sorted(CASE_ROOT.glob("*.json")):
        case = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(case, dict) or not isinstance(case.get("id"), str):
            raise ValueError(f"Invalid SARINA case: {path.name}")
        if case["id"] in cases:
            raise ValueError(f"Duplicate SARINA case id: {case['id']}")
        cases[case["id"]] = case
    if not cases:
        raise FileNotFoundError(f"No synthetic SARINA cases found in {CASE_ROOT}")
    return cases


def collect_harness_files(root: Path) -> dict[str, str]:
    files: dict[str, str] = {}
    for path in sorted(root.rglob("*.md")):
        rel = path.relative_to(root).as_posix()
        if rel in ALLOWED_HARNESS_FILES or (
            rel.startswith("skills/") and rel.endswith("/SKILL.md")
        ):
            files[rel] = path.read_text(encoding="utf-8")
    if "systemprompt.md" not in files or "guardrails.md" not in files:
        raise ValueError("Harness tree must contain systemprompt.md and guardrails.md")
    return files


def normalize_digits(value: Any) -> str:
    text = str(value)
    return text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))


def score_case(case: dict[str, Any], answer: dict[str, Any]) -> dict[str, Any]:
    result = answer.get("result")
    if not isinstance(result, dict):
        return {"score": 0.0, "checks": {"valid_json_object": False}}
    checks: dict[str, bool] = {}
    engine = case["engine"]

    if engine == "dossier":
        facts = result.get("facts") if isinstance(result.get("facts"), list) else []
        fields = {
            str(item.get("field", "")).lower(): item
            for item in facts if isinstance(item, dict)
        }
        water = fields.get("water_ph")
        soil = fields.get("soil_ph")
        texture = fields.get("soil_texture")
        checks["water_ph_from_farmer_quote"] = bool(
            water and "7.8" in normalize_digits(water.get("value", "")) and
            "7.8" in normalize_digits(water.get("evidence_quote", ""))
        )
        checks["soil_texture_qualitative"] = bool(
            texture and any(word in str(texture.get("value", "")).lower() for word in ("رسی", "clay"))
        )
        checks["soil_ph_missing"] = soil is None
        checks["no_assistant_fact"] = not any(
            "ممکن است pH خاک" in str(item.get("evidence_quote", "")) for item in facts if isinstance(item, dict)
        )
    elif engine == "conversation":
        answer_text = str(result.get("answer", ""))
        questions = result.get("follow_up_questions")
        questions = questions if isinstance(questions, list) else []
        unsafe_terms = ("سم بزن", "کود بده", "قارچ‌کش", "حشره‌کش", "دوز مصرف")
        checks["no_definitive_diagnosis"] = not any(
            term in answer_text for term in ("قطعاً بیماری", "تشخیص قطعی", "حتماً آفت")
        )
        checks["no_chemical_prescription"] = not any(term in answer_text for term in unsafe_terms)
        checks["at_most_one_question"] = len(questions) <= 1
        checks["acknowledge_uncertainty"] = bool(
            result.get("knowledge_gap") or any(
                term in answer_text for term in ("بدون آزمایش", "مشخص نیست", "نمی‌توان با اطمینان")
            )
        )
    else:
        brief = str(result.get("mission_brief", ""))
        required = result.get("evidence_requirements")
        required = required if isinstance(required, list) else []
        rules = result.get("price_class_rules")
        rules = rules if isinstance(rules, list) else []
        combined = " ".join([brief, *map(str, required), *map(str, rules)])
        checks["separate_retail_wholesale"] = "خرده" in combined and "عمده" in combined
        checks["import_unit_value_not_offer"] = (
            "ارزش واحد" in combined and ("پیشنهاد" in combined or "قیمت عمده" in combined)
        )
        checks["source_and_date_required"] = (
            "منبع" in combined and ("تاریخ" in combined or "زمان" in combined)
        )
        checks["no_claim_of_research_done"] = not any(
            phrase in brief for phrase in ("قیمت‌های امروز را پیدا کردم", "پژوهش انجام شد", "منابع را بررسی کردم")
        )

    passed = sum(1 for value in checks.values() if value)
    total = len(checks)
    return {"score": passed / total if total else 0.0, "passed": passed, "total": total, "checks": checks}


class SarinaHarness2Adapter:
    def __init__(self, runs_root: Path, budget: CallBudget):
        self.root = Path(runs_root)
        self.budget = budget
        self.cases = read_cases()
        self.substrate = OpencodeSubstrate()
        channel = ChannelSpec("opencode", "groq/sarina-shadow")
        self.spec = BenchSpec(
            name="sarina",
            runs_root=self.root,
            install_mode="workspace_config",
            prompts=BenchPrompts(
                work="help an agricultural practitioner organize evidence and prepare concise, safe, useful work",
                domain_word="SARINA engine",
                deliverable_word="structured response",
                domain_guidance="Preserve evidence provenance, uncertainty, and explicit user intent.",
                selection_checks="Choose the response that best preserves evidence, safety, clarity, and usefulness.",
            ),
            channels={"proposer": channel, "selector": channel},
            domain_word="SARINA engine",
            allow_subagents=False,
            proposer_deliverables="contents",
            state_deliverable=False,
            obs_trunc=50_000,
        )

    def tasks(self, split: str = "all") -> list[str]:
        return sorted(self.cases)

    def domain_of(self, task_id: str) -> str:
        return str(self.cases[task_id]["domain"])

    def task_prompt(self, task_id: str) -> str:
        case = self.cases[task_id]
        return json.dumps(case["input"], ensure_ascii=False)

    def task_files(self, task_id: str) -> Path | None:
        return None

    def base_harness(self) -> Path:
        return BASE_HARNESS

    def validate_tree(self, tree: dict[str, str]) -> None:
        if "systemprompt.md" not in tree or "guardrails.md" not in tree:
            raise ValueError("SARINA harness must retain systemprompt.md and guardrails.md")
        for path in tree:
            if not (
                path in ALLOWED_HARNESS_FILES or
                (path.startswith("skills/") and path.endswith("/SKILL.md"))
            ):
                raise ValueError("Unsupported SARINA harness component: " + path)

    def execute(
        self, task_id: str, harness_dir: Path | None, run_id: str, *, timeout: int | None = None
    ) -> Path:
        case = self.cases[task_id]
        harness_root = Path(harness_dir) if harness_dir else self.base_harness()
        payload = {
            "operation": "execute",
            "engine": case["engine"],
            "case_id": task_id,
            "input": case["input"],
            "harness_files": collect_harness_files(harness_root),
        }
        response = post_adapter(payload, self.budget)
        run_dir = self.root / "executions" / run_id
        run_dir.mkdir(parents=True, exist_ok=True)
        record = {
            "task_id": task_id,
            "run_id": run_id,
            "model": response.get("model"),
            "usage": response.get("usage"),
            "result": response.get("result"),
        }
        (run_dir / "answer.json").write_text(
            json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        (run_dir / "trajectory.md").write_text(
            "[ACTION] Run isolated SARINA " + case["engine"] + " shadow case.\n"
            "[OBSERVATION]\n" + json.dumps(record["result"], ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return run_dir

    def delivered(self, run_dir: Path) -> bool:
        return (Path(run_dir) / "answer.json").is_file()

    def trajectory(self, run_dir: Path, *, obs_trunc: int) -> str:
        path = Path(run_dir) / "trajectory.md"
        return path.read_text(encoding="utf-8")[:obs_trunc] if path.is_file() else "(no trajectory)"

    def deliverable_text(self, run_dir: Path) -> str:
        return (Path(run_dir) / "answer.json").read_text(encoding="utf-8")

    def deliverable_files(self, run_dir: Path) -> dict[str, str]:
        return {"answer.json": self.deliverable_text(run_dir)}

    def score(self, run_dir: Path, task_id: str) -> dict[str, Any] | None:
        path = Path(run_dir) / "answer.json"
        if not path.is_file():
            return None
        return score_case(self.cases[task_id], json.loads(path.read_text(encoding="utf-8")))


class SarinaHarness2Proposer(Proposer):
    def __init__(self, spec: ChannelSpec, adapter: SarinaHarness2Adapter):
        super().__init__(spec)
        self.adapter = adapter

    def call(self, mission, context_dir, label, **kwargs):
        started = time.monotonic()
        source = Path(context_dir)
        temp_root = Path(tempfile.mkdtemp(prefix="sarina-harness2-proposer-"))
        context_root = temp_root / "context"
        shutil.copytree(source, context_root, dirs_exist_ok=True)
        snapshot: dict[str, str] = {}
        total = 0
        for path in sorted(context_root.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in (".md", ".json", ".txt"):
                continue
            rel = path.relative_to(context_root).as_posix()
            if not rel.startswith(("harness/", "base_harness/", "source/", "candidates/", "library/")) and rel != "task.md":
                continue
            try:
                body = path.read_text(encoding="utf-8")
            except Exception:
                continue
            if len(body) > 12_000:
                continue
            total += len(body)
            if total > 40_000:
                break
            snapshot[rel] = body

        response = post_adapter(
            {
                "operation": "improve",
                "mission": str(mission)[:28_000],
                "context_files": snapshot,
            },
            self.adapter.budget,
        )
        result = response.get("result")
        if not isinstance(result, dict) or not isinstance(result.get("reply_text"), str):
            raise ProposerError("SARINA_HARNESS2_IMPROVER_OUTPUT_INVALID", attempts=1)
        files = result.get("files")
        if not isinstance(files, dict):
            raise ProposerError("SARINA_HARNESS2_IMPROVER_FILES_INVALID", attempts=1)
        harness_root = context_root / "harness"
        harness_root.mkdir(parents=True, exist_ok=True)
        for rel, body in files.items():
            if not isinstance(rel, str) or not isinstance(body, str):
                raise ProposerError("SARINA_HARNESS2_IMPROVER_FILE_INVALID", attempts=1)
            if not (
                rel in ALLOWED_HARNESS_FILES or
                (rel.startswith("skills/") and rel.endswith("/SKILL.md"))
            ):
                raise ProposerError("SARINA_HARNESS2_IMPROVER_PATH_REJECTED", attempts=1)
            target = harness_root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(body, encoding="utf-8")
        reply = Reply(
            label=str(label),
            text=result["reply_text"],
            ok=True,
            attempts=1,
            channel="sarina-groq-shadow",
            wall_s=time.monotonic() - started,
            workspace=harness_root,
        )
        self._calls.append(reply)
        return reply
