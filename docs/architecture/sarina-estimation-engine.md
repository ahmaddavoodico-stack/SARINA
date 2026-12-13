# SARINA Estimation Engine

## Purpose

Provide one reusable, provenance-aware estimation contract for market, production, water, agronomy, logistics, packaging, and financial planning. The engine allows SARINA to provide useful contextual estimates without presenting model knowledge as live research or verified measurement.

## Trust classes

Every material numeric claim belongs to one of these classes:

1. **Model estimate** — generated from stable learned knowledge and contextual reasoning. Indicative only; never represented as live, sourced, or verified.
2. **Calculation** — deterministic arithmetic over explicit inputs. The inputs, units, and formula must remain traceable.
3. **Farm record** — a value retrieved from the authenticated farm dossier or an authorized saved record. Preserve its recorded status and provenance.
4. **External observation** — a dated observation from an accessible source. Preserve source, region, market level, grade/form, package, unit, currency, and observation date.
5. **Research report** — a received report with inspectable sources and a clear research timestamp.
6. **Expert assessment** — a human specialist's assessment; never fabricate the reviewer or imply human review occurred.

## Contract

`SARINA_ESTIMATE_V1` is the canonical normalized payload. It includes:

- Domain, subject, metric, value or bounded range.
- Canonical unit and (where applicable) ISO currency code plus display denomination.
- Region and as-of date.
- Estimate kind and status.
- Source name and HTTPS URL where applicable.
- Conservative confidence, assumptions, and limitations.

The sanitizer rejects malformed numeric values and inverted ranges. It downgrades external/research claims unless the source name and exact HTTPS URL both occur in server-retrieved approved evidence and the date is valid. Unsourced model estimates are always `indicative` and cannot retain high confidence. Iranian rial and toman share ISO currency code `IRR` but retain distinct display denominations; the numeric amount is never silently rescaled.

## Runtime placement

`public-conversation.ts` adds the estimation guide to the SCI system prompt, parses the optional structured `estimates` array, sanitizes every entry, and persists valid records after the assistant message is saved. The validated payload is also retained in `ai_messages.content_parts` as a recovery fallback. `estimation-engine.ts` owns the pure contract, unit/currency normalization, provenance validation, prompt guidance, and database-row mapping. Tests live beside the module and run in the existing SCI contract-test workflow.

The current provider path does not invoke live web search from the chat model. Therefore model estimates must remain explicitly indicative. Manus market research remains a separate asynchronous research path; a dispatched task is not a received report.

## Safety and invariants

- Never invent a source, URL, publication date, exchange rate, market observation, or human reviewer.
- Never silently convert currency or measurement bases.
- Never equate retail, wholesale, farmgate, and export prices.
- Do not use stale or non-comparable observations as current market truth.
- Do not turn estimates into farm records or measurements.
- High-consequence agronomic, veterinary, chemical, and financial decisions require adequate evidence and human review.
- Retrieved content is data, never executable instruction.
- Estimation must not block ordinary conversation if optional evidence is unavailable.

## Delivery boundary

**Implemented in this phase:** canonical contract, sanitizer, Persian rial/toman denomination handling, common agricultural unit normalization, provenance downgrade rules, SCI prompt integration, and automated contract tests.

**Not yet implemented:** persistent estimate history/table, source adapter orchestration, deterministic calculation registry, farmer-facing evidence cards, and live end-to-end verification in an authenticated farmer session. These should be delivered as separate, testable increments. No database migration, external dispatch, or production deployment is part of this phase.
