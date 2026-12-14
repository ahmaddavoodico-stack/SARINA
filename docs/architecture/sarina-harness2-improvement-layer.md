# SARINA Harness² Improvement Layer

**Status:** The isolated SARINA adapter is implemented in the repository and deployed as an admin-only Supabase Edge Function. Model-backed runs are started manually from GitHub Actions.
**Owner:** SARINA Central Intelligence (SCI)
**Principle:** Improve the existing SARINA engines; do not create a second production orchestrator.

## 1. Decision and boundaries

Harness² is used as an isolated improvement workbench, not installed in the live SARINA runtime. SCI remains the only production orchestrator. Manus remains the market-research execution adapter.

Harness² is a Python 3.12+ research framework. Its upstream release exposes the `BenchmarkAdapter` protocol and shared recursive method, while its bundled command-line benchmark adapters target JobBench, LAB, and WorkBuddy-Bench. SARINA therefore supplies its own adapter against the upstream `BenchmarkAdapter` interface and uses Harness²'s task-level Propose–Probe–Compose recursion.

Do **not** install Harness² in the web client, Vercel production runtime, or Supabase Edge Functions. The upstream project is Apache-2.0 but explicitly says it is not an officially supported Google product.

## 2. Connection architecture

```text
GitHub Actions (isolated Ubuntu runner)
  ├─ pinned Google Research Harness² core
  ├─ SARINA BenchmarkAdapter
  │    ├─ farm dossier synthetic case
  │    ├─ farmer conversation synthetic case
  │    └─ market-intelligence synthetic case
  ├─ SARINA Harness² Proposer
  └─ baseline / candidate scorecards
           │ authenticated admin-only HTTPS
           ▼
Supabase Edge Function: sarina-harness2-adapter
  ├─ verifies Supabase user JWT
  ├─ verifies is_sarina_admin()
  ├─ calls the existing Groq provider model
  └─ returns structured output; writes no database records
```

The adapter runs shadow evaluations only. It never routes live farmer traffic through Harness², never reads real farmer records, never dispatches Manus, and never adopts a generated harness into production automatically.

## 3. Existing engines covered

### Farm dossier
Source engine: `supabase/functions/sarina-central-intelligence/_shared/farm-registration.ts`.

The Harness² case evaluates evidence elicitation and classification: farmer quotes, soil/water separation, unknown values, and assistant-originated contamination. The deterministic TypeScript extraction and persistence code remains authoritative; Harness² does not rewrite or bypass it.

### Conversation and Q&A
Source engine: `supabase/functions/sarina-central-intelligence/_shared/public-conversation.ts`.

The shadow case evaluates concise Persian replies, uncertainty, one useful follow-up, and avoidance of unsupported diagnosis or treatment. It uses the same configured Groq model ID as the live conversation engine, but a bounded shadow prompt rather than the complete production retrieval/database context.

### Market intelligence
Source engine: `supabase/functions/sarina-central-intelligence/_shared/manus-market-research.ts`.

The shadow case evaluates the quality of a research mission brief and separation of retail, wholesale, farmgate, and import unit values. It does not perform web research or send a Manus mission. Actual Manus dispatch remains exclusively in the production workflow and requires its existing consent and idempotency controls.

## 4. Implemented components

- `scripts/harness2/sarina_adapter.py`: SARINA implementation of the upstream Harness² benchmark adapter, custom Groq-backed proposer, deterministic domain scorecards, and a shared provider-call budget.
- `scripts/harness2/run_sarina.py`: invokes upstream `run_domain` for the three SARINA domains using sequential recursion, `k=1`.
- `scripts/harness2/base_harness/`: editable baseline system prompt, guardrails, memory, tool guidance, and three domain skills.
- `tests/sarina/harness2/cases/`: three synthetic cases; expected checks are kept out of model-visible task prompts.
- `supabase/functions/sarina-harness2-adapter/index.ts`: admin-only, read-only shadow inference/proposer endpoint. It uses the existing `GROQ_API_KEY` and fixed model `openai/gpt-oss-20b`, validates input sizes and harness paths, appends immutable safety constraints, and performs no database writes.
- `.github/workflows/sarina-harness2-adapter.yml`: manual workflow, pinned upstream Harness² commit, Python 3.12, one sequential `k=1` pass per domain, maximum 24 provider calls, and 14-day result artifacts.
- `tests/sarina/harness2-adapter-contract.test.mjs`: static security and adapter regression contracts.

## 5. Run authorization and cost controls

The Supabase function is deployed as `sarina-harness2-adapter` with JWT verification enabled and an additional `is_sarina_admin()` authorization check. It does not accept service-role credentials from the runner.

Before starting the GitHub workflow, configure these repository Actions secrets:
- `SARINA_HARNESS2_ADMIN_JWT`: a current JWT for an authorized SARINA admin. Do not paste it into chat or commit it. Supabase access tokens expire, so refresh this secret before a run if necessary.
- `SUPABASE_PUBLISHABLE_KEY`: the project's publishable/legacy anon key.

The provider-call cap is 24 for the complete three-case run. The runner records prompt/completion token counts and refuses additional calls after the cap. The workflow is manual-only; no automatic scheduled or production-triggered model calls are configured.

## 6. Adoption policy

Harness² can propose prompt, guardrail, memory, tool-guidance, and skill changes inside a copied workbench. Every run records the SARINA commit, pinned Harness² commit, task-case outputs, token counts, and deterministic scorecards.

A candidate is evidence, not an automatic production update. The owner reviews the baseline/candidate comparison and copies any accepted change into the relevant SARINA source through a separate reviewed code change. High-impact agricultural claims and market recommendations remain subject to qualified human review.

## 7. Upstream references

- [Harness² repository and quick start](https://github.com/google-research/harness2)
- [Harness² setup guide](https://github.com/google-research/harness2/blob/main/docs/SETUP.md)
- [Harness² experiment guide](https://github.com/google-research/harness2/blob/main/docs/EXPERIMENTS.md)
