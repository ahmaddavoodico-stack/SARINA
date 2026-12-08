# SARINA — Prioritized Task Queue
**Document role:** Shared execution backlog and owner-approval gates  
**Last consolidated:** 2026-12-08  
**Repository:** `ahmaddavoodico-stack/SARINA`

## Operating rule

Work on one bounded task at a time. First inspect and report; then request approval for implementation when behavior, data, security, cost, schema, or production may change. Do not treat presence in this queue as implementation authorization.

Priority order is deliberate: restore dependable access and installation first, then stabilize the existing product, then advance ecosystem capabilities.

## P0 — Establish reliable shared repository access

**Goal:** Confirm that the engineering agent can read the actual current SARINA source from the connected GitHub repository.

Tasks:
- In Claude Project Knowledge, sync the selected repository/branch and read `README.md`, `SARINA_MASTER_VISION.md`, and `SARINA_ARCHITECTURE.md`.
- Report repository name, selected branch, latest visible commit, exact file paths read, and a short content-specific summary.
- Distinguish Project Knowledge file access from local shell/clone access. A failed clone due to disabled network does not prove the GitHub connector cannot read files.
- Do not disconnect/re-authorize a working connector merely because a separate container cannot clone.
- Confirm whether the agent can create a proposed change/PR only when that capability is needed and separately approved.

**Acceptance:** The agent accurately summarizes at least two repository files and identifies the branch/commit it read. No code or deployment changes.

## P1 — Diagnose Android PWA download / installation problem

**Goal:** Find the reproducible root cause before changing code.

Read-only investigation:
- Ask the owner for the exact observed failure only if not already documented: download link absent, install option absent, install fails, app does not launch, or update/cache failure.
- Match the live Vercel production deployment to its source commit.
- Inspect `index.html`, `public/manifest.webmanifest`, service worker source, `src/PwaInstall.tsx`, Vercel configuration/headers, icon files, and PWA workflows.
- Validate manifest JSON, icon paths/sizes/purpose/MIME, HTTPS, service-worker registration/scope, cache version and precache URLs, navigation fallback, update lifecycle, and installability requirements.
- Inspect deployed HTTP status, content type, cache headers, redirects, and browser console/network errors.
- Test Android Chrome on a real device. Record device/OS/browser versions and exact steps. Test iOS separately if relevant.
- Clearly distinguish a PWA install from downloading an APK/native app.

**Deliverable:** Root cause(s), exact evidence and files, minimal correction proposal, regression tests, rollback plan. No code changes during diagnosis.

**Acceptance:** Failure is reproduced or the missing evidence is explicitly identified; cause is supported by evidence, not guesswork.

## P2 — Critical code and integration audit

**Goal:** Identify defects that block reliable pilot use.

Scope:
- build, type-check, tests, imports/dependencies and runtime errors;
- authentication, role boundaries, RLS/RPC/storage authorization;
- farmer registration and conversational data capture;
- farm area/geometry correctness and map data integrity;
- farmer–specialist consultation and spatial annotation flow;
- marketplace seller review, catalog lifecycle, buyer/seller communication;
- mobile RTL usability, loading/empty/error/retry/reconnect states;
- deployment/source drift and workflow reliability.

**Deliverable:** Severity-ranked defect register with exact file paths, reproduction steps, expected vs actual behavior, security/data impact, and proposed tests.

**Acceptance:** No unsupported "complete" claims; all high-severity findings are evidence-backed.

## P3 — Agricultural Business & Professional Ecosystem audit

**Goal:** Reconcile the approved ecosystem direction with existing implementation and avoid rebuilding what already exists.

Audit:
- marketplace product cards and approved supplier stores;
- farmer/producer storefront and privacy-controlled farm/harvest disclosures;
- professional profiles for farmers, specialists, buyers, companies, and suppliers;
- two-way follows and categorized "following" activity;
- professional knowledge/content and collaboration workflows;
- buyer requirements, produce offers, inquiries, negotiation and future order/contract lifecycle;
- central conversation experience with product/farm/case context and role-based permissions.

**Deliverable:** Capability matrix (implemented / partial / documented only / missing / blocked), exact evidence, reuse plan, dependency map, phased UX proposal, and security gaps.

**Acceptance:** Existing UI, tables, migrations, RLS, and workflows are reconciled before any new schema or parallel feature is proposed.

## P4 — Farm Scene Engine v2 audit and integration planning

**Goal:** Verify the exact owner-provided engine archive and its fit with SARINA.

Tasks:
- Verify exact archive identity, SHA-256, file list, source structure, tests, and package scripts.
- Do not substitute an older or similarly named ZIP.
- Audit pure engine boundaries, renderer assumptions, data schema, stable IDs, provenance, picking, incremental updates, and license/dependency risks.
- Map its input/output contract to actual SARINA farm/spatial records.
- Define mobile/browser performance and shared farmer–specialist annotation acceptance tests.

**Deliverable:** Source-package audit and isolated integration plan.

**Acceptance:** No replacement of current renderer, migration, production-data change, or deployment until owner approval and all gates in `docs/3d/SARINA-FARM-SCENE-ENGINE-ADOPTION.md` pass.

## P5 — Implementation and release (approval required per task)

Only after the relevant audit and explicit owner approval:
1. Implement the smallest safe change on `feature/farmer-portal-foundation`.
2. Preserve existing behavior and migrations; add forward-only schema changes only when proven necessary and separately approved.
3. Run focused tests, security tests, type-check/build, and regression tests.
4. Review the diff and report exact changed files and commit SHA.
5. Obtain owner approval before moving reviewed changes to `main`.
6. Obtain separate owner approval before production deployment or production data/configuration changes.
7. Verify the deployed behavior and retain rollback instructions.

## Task status template

For every task, record:
- Status: queued / investigating / blocked / awaiting owner approval / implementing / testing / complete.
- Agent and environment:
- Repository branch and commit SHA:
- Evidence inspected:
- Findings:
- Changed files (or "none"):
- Tests run and results:
- Risks / unresolved questions:
- Owner decision required:
- Next action:

## Current queue state — 2026-12-08

- P0: queued — Claude Project Knowledge repository connection was selected; actual content-read verification is pending.
- P1: queued — PWA install/download root cause is not yet verified.
- P2: queued — comprehensive code audit is not yet completed.
- P3: queued — ecosystem implementation status requires reconciliation against current source and live database.
- P4: blocked pending exact v2 engine archive receipt and integrity verification.
- P5: not authorized — no implementation or deployment is authorized by this queue.
