# SARINA Harness² Improvement Layer

**Status:** Isolated Harness² workbench runner is installed in GitHub Actions; SARINA-specific model-backed refinement is the next integration step.
**Owner:** SARINA Central Intelligence (SCI)
**Principle:** Improve the existing SARINA engines; do not create a second orchestrator.

## 1. Decision

Adopt the research method and selected tooling from [Google Research Harness²](https://github.com/google-research/harness2) as an optional, isolated improvement workbench.

Do **not** install Harness² in the web client, Vercel production runtime, or Supabase Edge Functions. SARINA's production stack is TypeScript/Deno and should remain lean. Harness² is a Python 3.12+ research workbench; run it in a separate Linux workspace/runner.

Harness² is a Google Research open-source project under Apache-2.0, but its README explicitly says it is not an officially supported Google product. Its package declares no mandatory Python dependencies; the `render` and `bridge` extras are optional.

## 2. Existing engines to improve

### Farm dossier
Existing implementation:
- `supabase/functions/sarina-central-intelligence/_shared/farm-registration.ts`
- Extracts only farmer-authored facts.
- Keeps soil and water evidence separate.
- Preserves qualitative observations and evidence class.
- Tracks missing fields, confidence, conversation flow, and one compact next-question pack.
- Merges extracted data into the existing dossier flow.

Improvement targets:
- fact extraction precision and recall;
- no assistant-originated contamination;
- no fabricated values or unit conversions;
- evidence provenance and temporal scope;
- question usefulness, brevity, and non-repetition;
- correct uncertainty and completion state.

### Conversation and Q&A
Existing implementation:
- `supabase/functions/sarina-central-intelligence/_shared/public-conversation.ts`
- Uses language/dialect guidance, FAQ retrieval, dossier-knowledge retrieval, knowledge-gap capture, conversation behavior/review guidance, mission context, and farm-registration extraction.

Improvement targets:
- relevance and factual support;
- correct use of retrieved knowledge;
- language/dialect consistency;
- concise multi-field question packs;
- continuity without repeating resolved questions;
- safe refusal/escalation when evidence is insufficient.

### Market intelligence
Existing implementation:
- `supabase/functions/sarina-central-intelligence/_shared/manus-market-research.ts`
- Dispatches idempotent Manus research missions and stores private drafts.
- Existing mission instructions distinguish retail from wholesale, distinguish trade import unit values from wholesale offers, and request source/date traceability.

Improvement targets:
- source authority and traceability;
- price class correctness (farmgate, wholesale, retail, import unit value);
- normalization and comparable product/variety/grade;
- observation date and stale-data handling;
- market-country and HS-code scope;
- conflict handling and explicit evidence gaps.

## 3. Integration architecture

1. **Production engines remain authoritative.** SCI remains the only orchestrator. Manus remains an execution adapter for market research.
2. **Evaluation corpus is anonymized.** Use synthetic or explicitly approved, de-identified cases. Never send private farmer conversations, personal identifiers, credentials, or raw farm records to an external improver by default.
3. **Reference baseline is frozen.** Every evaluation records commit SHA, case-set version, model/provider identifiers, prompt/harness version, and run timestamp.
4. **Propose.** Harness² may propose changes to a copied, task-scoped harness (prompt, guardrails, memory/tool guidance, skills, scripts, or plugins).
5. **Probe.** Execute baseline and candidate on the same case set with identical model, tool permissions, context, and budget. Capture outputs, tool traces, source URLs, latency, and cost where available.
6. **Compose.** Use behavioral contrasts to produce a candidate harness and evidence-backed lessons. Harness²'s contrastive method is not a correctness oracle.
7. **Judge.** Run deterministic SARINA contract checks and domain-specific scoring. Human review is required for new agricultural claims, market recommendations with commercial impact, safety-sensitive advice, or any promotion into trusted knowledge.
8. **Adopt.** Only a separately reviewed change may be copied into production. No auto-edit, auto-publish, or self-promotion of generated knowledge.

## 4. Installed workbench

Workflow: `.github/workflows/sarina-harness2-workbench.yml`

- Runs on a separate ephemeral Ubuntu GitHub Actions runner.
- Installs Python 3.12, `uv`, and the upstream Harness² package in the runner's temporary directory.
- Resolves and records the exact upstream Git commit used for each run.
- Runs the upstream credential-free `harness2-demo` and stores its output as a short-lived workflow artifact.
- Does not add Python dependencies to SARINA, Vercel, or Supabase; does not receive production secrets or farmer data.

This establishes the isolated Harness² environment. It is **not yet a SARINA engine optimization run**.

## 5. SARINA-specific adoption path

The upstream release currently exposes built-in adapters for JobBench, LAB, and WorkBuddy-Bench, with OpenCode and Codex executors. It does not ship a native SARINA benchmark adapter. Therefore, the correct next integration is a small SARINA adapter that presents anonymized dossier, conversation, and market-research cases to Harness² without routing live farmer traffic through it.

The adapter must:
- call the existing SCI engine in baseline mode and candidate mode with identical inputs;
- pass only synthetic or approved de-identified cases;
- keep external tools read-only during probing;
- capture structured outputs and score them against SARINA's deterministic contracts;
- keep Manus market research as a separate execution adapter;
- require owner review before adopting any candidate prompt, guardrail, or skill.

Model-backed refinement also requires an executor/improver supported by Harness² (OpenCode or its Codex Responses API route) and credentials configured as GitHub Actions secrets. No such provider credentials are assumed or copied from production. Do not start paid model calls until the provider and cost ceiling are explicitly configured.

## 6. First evaluation gates

### Dossier gates
- All extracted facts must be traceable to farmer-authored evidence.
- Soil measurements must never be populated from water measurements or vice versa.
- Unknown numeric values remain unknown; qualitative descriptions stay qualitative.
- Assistant suggestions must not become farmer facts.
- No more than one compact follow-up question pack per turn.
- A completed step must have explicit supporting farmer evidence.

### Conversation gates
- Answers must be supported by retrieved knowledge or clearly marked uncertainty.
- Language and dialect must match the user where supported.
- The assistant must not repeat a resolved question without a reason.
- High-impact agronomic decisions must escalate when essential evidence is missing.

### Market gates
- Every price observation must identify its price class, product/variety, geography, currency, unit, source, and observation/publication date where available.
- Retail listings cannot be presented as wholesale or farmgate prices.
- Import unit values cannot be represented as offers or wholesale quotations.
- Missing evidence must be reported, never filled with an invented estimate.
- Conflicting/stale evidence must remain visible.

## 7. Upstream references

- [Harness² repository and quick start](https://github.com/google-research/harness2)
- [Harness² setup guide](https://github.com/google-research/harness2/blob/main/docs/SETUP.md)
- [Harness² experiment guide](https://github.com/google-research/harness2/blob/main/docs/EXPERIMENTS.md)
