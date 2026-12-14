# SARINA Harness² Improvement Layer

**Status:** Phase 1 implementation — isolated quality contracts and regression tests added; model-backed Harness² execution is not yet enabled.
**Owner:** SARINA Central Intelligence (SCI)
**Principle:** Improve the existing SARINA engines; do not create a second orchestrator.

## 1. Decision

Adopt the research method and selected tooling from [Google Research Harness²](https://github.com/google-research/harness2) as an optional, isolated improvement workbench.

Do **not** install Harness² in the web client, Vercel production runtime, or Supabase Edge Functions. SARINA's production stack is TypeScript/Deno and should remain lean. Harness² is a Python 3.12+ research workbench; run it in a separate Linux workspace/runner.

Harness² is a Google Research open-source project under Apache-2.0, but its README explicitly says it is not an officially supported Google product. Its package declares no mandatory Python dependencies; the `render` and `bridge` extras are optional. Benchmark setup adds substantial dependencies and datasets, so SARINA must not install the benchmark suites for its first integration.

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

## 4. First evaluation gates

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

## 5. Initial execution profile

Start with one task and one recursion step:
- Harness² version pinned to a reviewed commit/release.
- Linux, Python 3.12, `uv`.
- `--k 1 --mode sequential`.
- One anonymized case per domain in the first smoke run.
- No full JobBench, LAB, or WorkBuddy benchmark downloads.
- No production secrets or live customer data.
- No external tool write permissions during probing.

The upstream local demo can be used to verify the toolchain without model credentials. Model-backed refinement requires an explicitly configured executor/improver and incurs provider costs. A successful demo is not evidence that SARINA's own model harness has improved.

## 6. Current implementation boundary

Phase 1 adds repository-level regression contracts that protect existing dossier, conversation, and market-research behavior. It deliberately does not add a Python dependency to the Vite app or Supabase Edge Functions, does not change farmer-facing prompts, and does not change live Manus dispatch.

Next phase, after CI passes:
- create the anonymized SARINA evaluation case set;
- add a runner adapter that invokes the pinned Harness² CLI in an isolated Linux job;
- produce baseline-vs-candidate scorecards and cost records;
- require owner approval before any candidate is adopted.

## 7. Upstream references

- [Harness² repository and quick start](https://github.com/google-research/harness2)
- [Harness² setup guide](https://github.com/google-research/harness2/blob/main/docs/SETUP.md)
- [Harness² experiment guide](https://github.com/google-research/harness2/blob/main/docs/EXPERIMENTS.md)
