# SARINA Agricultural Knowledge Repository

This directory contains version-controlled, reviewable source records and schemas for SAI. It complements the existing Supabase agricultural knowledge catalog; it does not replace the runtime database or create a second source of farm/customer records.

## Source-of-truth boundary

- **Git repository:** canonical reviewed definitions, schemas, source metadata, curated regional knowledge packs and anonymized pilot learning artifacts.
- **Supabase:** searchable runtime projection, publication-aware access, retrieval and review history.
- **SCI:** sole task router, workflow authority and safety/policy enforcement.
- **SAI:** knowledge retrieval, context matching, evidence synthesis and candidate learning.

Every imported runtime record must retain its repository path, content version/hash, import timestamp and review state. A repository commit alone does not make agronomic content approved or farmer-visible.

## Directory map

- `schemas/`: machine-readable contracts. Breaking schema changes require versioning and migration notes.
- `plants/`: crop, tree, cultivar and useful-plant profiles.
- `intercropping/`: context-bounded companion relationships, designs and contraindications.
- `regions/`: agroecological context and region-specific crop/pest/calendar packs.
- `productivity/`: source-backed yield, quality and water-productivity references.
- `cases/`: consented, anonymized, reviewed case-derived learning candidates only.
- `pilots/`: anonymized trial protocols and observations; never private raw farm documents.

## Record requirements

Each content record must identify:
- stable ID and schema version;
- status: draft, pending_review, approved, published, deprecated or rejected;
- language/localized names where relevant;
- crop/variety/region and applicability boundaries;
- provenance, citations, license/usage notes and source dates;
- evidence grade, confidence, limitations and unresolved questions;
- reviewer and review timestamps for approval/publication;
- valid-from/valid-until or a review trigger.

Use ISO 8601 dates and explicit units. Preserve original source units when normalizing values. Use `null` or an explicit unknown state rather than fabricated defaults.

## Evidence classes

Keep provenance class separate from evidence grade:
- primary peer-reviewed research;
- official government/international guidance;
- university/extension publication;
- laboratory or accredited measurement;
- qualified specialist assessment;
- farmer-reported observation;
- sensor or imported dataset;
- model-generated hypothesis.

A model-generated hypothesis or single farmer report cannot be promoted directly to published knowledge. Contradictions and failed/inconclusive cases must be retained for review.

## Publication and safety

- New records begin as `draft`.
- Published records require traceable sources, scope, reviewer and the existing database publication controls.
- High/critical risk requires qualified specialist review and escalation policy.
- Chemical control requires current local registration/label and jurisdiction-specific review. No generic dose is inferred.
- Farmer-facing retrieval must never expose drafts, private case data or restricted review notes.
- Do not add identifiable farm/customer details to this directory.

## Validation

Before import or publication:
1. validate JSON against the schema version;
2. check units, ranges, required provenance and applicability;
3. check contradictions and contraindications;
4. verify source links, dates, license and local relevance;
5. run crop/variety/region retrieval and privacy tests;
6. obtain required human review;
7. record the import commit and content hash in the runtime record.

No Supabase schema or production data changes are implied by adding files here. Database migrations and import jobs require a separate reviewed implementation.

## Farm-context integration for intercropping screening

The SCI intercropping evaluator receives a conservative context projection from the authenticated farm-land-context response:

- **Soil texture:** prefer an explicit laboratory record; otherwise retain a farmer-reported texture with its provenance marked as unverified.
- **Drainage and water availability:** an explicit farmer-reported adverse condition can raise a precautionary stop. The absence of a complaint never establishes adequate drainage or adequate water supply.
- **Water quality:** treated as known only when a laboratory water record contains EC plus at least one secondary indicator (SAR, chloride, boron, or TDS).
- **Cultivar:** Barhi is passed only when the existing crop-scope inference recognizes the date-palm variety as Barhi.
- **Region:** never reverse-inferred from coordinates in this evaluator; a named region must exist in the farm/location profile.
- **Objective:** inferred only when the user's wording clearly identifies one of the catalogued objectives.

The evaluator emits a provenance/quality summary alongside its missing-context list. If no published relationship is found, SCI receives a safe fallback instruction: do not invent compatibility, spacing, yield, irrigation quantities, fertilizer rates, or pest-control effects. Draft relations remain unavailable to farmer-facing retrieval. These changes do not publish the current banana/clover drafts or apply the new runtime migration.

## Pilot 001 — first field-learning protocol

The anonymized Sabz Nasehi orchard is the first structured SAI field-learning candidate for date palm (reported Barhi) + banana + clover. The protocol and blank template are intentionally separate from the farmer's private farm record:

- `pilots/pilot-001-observation-protocol.md`: baseline, plot design, repeat observations, metrics, escalation and specialist review.
- `pilots/pilot-001-observation-template.json`: empty baseline and event containers; unmeasured values remain `null` or empty.
- `schemas/pilot-observation.schema.json`: provenance-aware contract for each dated observation record.
- `pilots/pilot-001-anonymized.md`: current reported context, unknowns and hypotheses.

Each observation records when it happened, what was observed, unit and method, source and verification state. Farmer reports are not silently upgraded to laboratory facts. Date-palm, banana and clover productivity remain separate; water productivity is calculated only from defensible measured water volume. A single pilot cannot establish universal intercropping suitability or a causal yield effect. All candidate findings require anonymization, data-quality checks and qualified specialist review before any SAI knowledge publication.
