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
