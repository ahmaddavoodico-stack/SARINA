from __future__ import annotations

import json
import os
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from harness2.core.schedule import run_domain

from sarina_adapter import CallBudget, SarinaHarness2Adapter, SarinaHarness2Proposer

ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    harness2_source = os.environ.get("HARNESS2_SOURCE_DIR", "").strip()
    if harness2_source:
        sys.path.insert(0, harness2_source)

    run_tag = os.environ.get("GITHUB_RUN_ID", "manual")
    attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "1")
    output_root = ROOT / "harness2-runs" / f"sarina-{run_tag}-{attempt}"
    output_root.mkdir(parents=True, exist_ok=True)

    budget = CallBudget()
    adapter = SarinaHarness2Adapter(output_root / "runs", budget)
    proposer = SarinaHarness2Proposer(adapter.spec.channels["proposer"], adapter)

    by_domain: dict[str, list[str]] = defaultdict(list)
    for task_id in adapter.tasks():
        by_domain[adapter.domain_of(task_id)].append(task_id)

    results = []
    for domain in sorted(by_domain):
        result = run_domain(
            domain,
            sorted(by_domain[domain]),
            1,
            adapter=adapter,
            prop=proposer,
            runs_root=adapter.spec.runs_root,
            library_root=output_root / "library",
            modes=("seq",),
            tag="sarina-shadow",
        )
        results.append(result)

    scorecards = []
    for answer_path in sorted((output_root / "runs").rglob("answer.json")):
        try:
            record = json.loads(answer_path.read_text(encoding="utf-8"))
            task_id = record["task_id"]
            score = adapter.score(answer_path.parent, task_id)
            scorecards.append({
                "task_id": task_id,
                "run_id": record.get("run_id"),
                "model": record.get("model"),
                "usage": record.get("usage"),
                "scorecard": score,
            })
        except Exception as exc:
            scorecards.append({
                "path": str(answer_path.relative_to(output_root)),
                "error": type(exc).__name__,
            })

    grouped: dict[str, dict[str, list[float]]] = defaultdict(lambda: {"baseline": [], "candidate": []})
    for row in scorecards:
        run_id = str(row.get("run_id") or "")
        scorecard = row.get("scorecard")
        if not isinstance(scorecard, dict) or not isinstance(scorecard.get("score"), (int, float)):
            continue
        label = run_id.rsplit("/", 1)[-1]
        if label.startswith("base"):
            grouped[str(row.get("task_id"))]["baseline"].append(float(scorecard["score"]))
        elif label == "c1":
            grouped[str(row.get("task_id"))]["candidate"].append(float(scorecard["score"]))
    comparisons = []
    for task_id, values in sorted(grouped.items()):
        baseline = values["baseline"]
        candidate = values["candidate"]
        if baseline and candidate:
            baseline_mean = sum(baseline) / len(baseline)
            candidate_score = candidate[-1]
            comparisons.append({
                "task_id": task_id,
                "baseline_mean": round(baseline_mean, 4),
                "candidate_score": round(candidate_score, 4),
                "delta": round(candidate_score - baseline_mean, 4),
            })

    report = {
        "schema": "SARINA_HARNESS2_RUN_V1",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "sarina_commit": os.environ.get("GITHUB_SHA"),
        "harness2_commit": os.environ.get("SARINA_HARNESS2_UPSTREAM_SHA"),
        "mode": "sequential",
        "k": 1,
        "synthetic_cases_only": True,
        "production_writes": False,
        "manus_dispatch": False,
        "provider_calls": budget.calls,
        "provider_call_limit": budget.maximum,
        "prompt_tokens": budget.prompt_tokens,
        "completion_tokens": budget.completion_tokens,
        "domains": results,
        "scorecards": scorecards,
        "baseline_candidate_comparisons": comparisons,
    }
    report_path = output_root / "sarina-harness2-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "report": str(report_path.relative_to(ROOT)),
        "domains": len(results),
        "provider_calls": budget.calls,
        "scorecards": len(scorecards),
        "failed_domains": sum(int(row.get("failed", 0)) for row in results),
    }, ensure_ascii=False))

    return 1 if any(int(row.get("failed", 0)) for row in results) or not scorecards else 0


if __name__ == "__main__":
    raise SystemExit(main())
