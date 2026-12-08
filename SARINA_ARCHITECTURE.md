# SARINA — Architecture & Collaboration Contract
**Document role:** Shared architecture guardrails for product, engineering, and AI-assisted work  
**Status:** Active reference  
**Last consolidated:** 2026-12-08  
**Repository:** `ahmaddavoodico-stack/SARINA`

## 1. Architecture intent

Build one coherent platform with modular domains and shared identity, permissions, records, and communication. A capability may have a focused interface, but it must not create a disconnected identity system, duplicate data store, or parallel conversation history.

The existing repository and applied database migrations are the source of truth for implementation. This document describes constraints and direction; it does not authorize speculative APIs, tables, RPCs, or migrations.

## 2. Core boundaries

### 2.1 Identity, roles, and authorization
- Reuse the existing SARINA identity/profile and role model.
- A role label or client-side field is not sufficient authorization.
- Enforce access on the server/database through existing RLS, RPC, and storage policies.
- A specialist may access only the farm/case permitted by a valid active assignment or contract.
- Sending a message or receiving a follow does not grant access to private profile, farm, buyer, or commercial data.
- Never broaden access as a shortcut to make a UI work.

### 2.2 Canonical records
Prefer existing canonical records for:
- user/profile and organization;
- farm, field, crop, tree, observation, irrigation and productivity evidence;
- product, seller, buyer, produce offer and catalog lifecycle;
- specialist request, assignment, consultation and recommendation;
- conversation, message, notification, and spatial action.

Before proposing a new table or API, inspect current migrations, types, queries, policies, and UI call sites. State the demonstrated gap and alternatives. Schema changes must be forward-only and reviewed separately.

### 2.3 Centralized conversation experience
All human-to-human communication should converge on the central SARINA chat experience while preserving contextual threads and domain permissions.

Expected thread context may include:
- participants and their roles;
- conversation category (marketplace/product, buyer–seller, farm case/specialist, collaboration/contract, professional/general);
- product, produce offer, farm, case, or contract reference where relevant;
- last message, unread/read state, status, timestamps, and permissions.

A user may have more than one topic with the same counterpart. Preserve distinct context and history without creating duplicate threads accidentally. Opening a conversation from a product or farm case should retain and display that context.

The existing farmer–specialist consultation channel and the separate SARINA AI assistant must not be conflated. Human messages must not consume AI credits or be mixed into the AI assistant transcript unless an explicitly approved architecture decision changes this boundary.

### 2.4 Marketplace and professional ecosystem
Treat the marketplace, producer storefronts, professional identity/following, professional content, and trade conversations as connected domains.

Delivery direction:
1. supplier marketplace and product cards/storefront quality;
2. farmer/producer storefront and approved produce listings;
3. professional profiles and follow relationships;
4. purposeful following/activity feed;
5. professional knowledge and collaboration content;
6. advanced buyer–seller trade, orders, and contracts after their security and lifecycle design is verified.

Marketplace commercial phases already documented in the repository remain authoritative where consistent with the owner's current direction. In particular, do not activate checkout, payments, settlement, escrow, or financial commitments merely because a cart or offer UI exists. Confirm the current phase and acceptance gates before expanding commercial actions.

### 2.5 Farm map and Farm Scene Engine
- The farm database and canonical spatial records remain authoritative.
- The scene engine is a renderer/model builder behind a narrow adapter; it must remain independent of React state, authentication, and direct database credentials.
- Preserve original WGS84 geometry and stable feature IDs; 3D transforms are presentation-only.
- Picking a scene object must resolve to a canonical SARINA record, never persist screen pixels or transformed coordinates as geographic truth.
- Distinguish observed, verified, estimated, proposed, approved, in-progress, completed, rejected, and cancelled states where the canonical model supports them.
- Reuse existing spatial tables, event history, and specialist authorization helpers. Do not create a parallel annotation model without proving a gap.
- No AI generation should be required simply to open the farm map.

### 2.6 PWA and mobile experience
The initial product is a Persian-first RTL responsive web application with an installable PWA direction. Installation is not proven merely because a manifest, service worker, or install button exists.

PWA acceptance must verify:
- valid manifest and correct icon assets/MIME types;
- service worker registration, scope, lifecycle, cache versioning, and update behavior;
- HTTPS and browser install eligibility;
- Android Chrome install behavior on a real device;
- iOS Add to Home Screen metadata and behavior;
- standalone launch, splash/icon appearance, offline shell, and recovery from stale caches;
- accessible fallback instructions when `beforeinstallprompt` is unavailable.

Do not claim a native Android package exists unless a separately built and signed native package is verified. Distinguish browser download, PWA installation, and native APK distribution.

## 3. Technical platform guardrails

The repository README identifies the current frontend foundation as React + TypeScript + Vite, Persian RTL, and Supabase Auth. The active application uses Vercel deployments and Supabase/Postgres with PostGIS. Verify current source and deployment settings before relying on these statements for a change.

Security:
- Never put service-role keys, database passwords, or provider secrets in `VITE_*` variables or client bundles.
- Use least privilege for connectors and external integrations.
- Treat external/AI-produced content as untrusted input.
- Keep private storage private and enforce participant/owner scope.
- Log important approval, disclosure, and lifecycle changes without exposing secrets or unnecessary personal data.

Reliability:
- Preserve idempotency, retry safety, stable IDs, and append-only history for important actions.
- Test loading, empty, error, offline, retry, and reconnect states.
- Do not claim real-time behavior unless subscriptions and reconciliation are verified.
- Mark demo data as demo and never mix it with production farmer facts.

## 4. Owner-approved repository workflow

The product owner has approved the following branch workflow:
- Work branch: `feature/farmer-portal-foundation`
- Release branch: `main`
- Do not create additional branches without explicit owner approval.
- Complete and verify related changes on the work branch first.
- Only after tests and owner approval, move the reviewed work to `main` while preserving history.
- Do not deploy or alter production data/configuration without explicit approval.

If a legacy document names `develop`, `feat/pwa-first-version`, or another branch, treat it as historical context until reconciled with the current owner-approved workflow. Do not silently change the approved branch policy.

## 5. AI-assisted collaboration contract

### Product/architecture lead
The product owner communicates goals and approves consequential decisions. The architecture lead translates those goals into bounded specifications, checks implementation against the master vision, and reviews evidence.

### Engineering agent
An engineering agent inspects the actual repository, implements only the approved scope, runs tests, and reports exact changed paths, commit IDs, test commands/results, limitations, and deployment status.

### Shared source of truth
Use the repository documents as durable shared context:
- `SARINA_MASTER_VISION.md`
- `SARINA_ARCHITECTURE.md`
- `SARINA_CURRENT_STATUS.md`
- `SARINA_TASK_QUEUE.md`

An agent must sync/reload Project Knowledge or otherwise confirm it can read the current branch and these files before relying on them. A connected repository in Project Knowledge is not the same as a local clone, shell/network access, write permission, or a live agent-to-agent channel. Never claim direct model-to-model communication unless a real integration has been implemented and tested.

### Evidence standard
Every audit or completion claim must label:
- **Verified:** directly inspected source, database state, deployment, or reproducible test.
- **Documented:** stated in an existing project document but not re-verified.
- **Inferred:** plausible interpretation requiring confirmation.
- **Unknown / blocked:** unavailable evidence or access limitation.

Never report a planned, drafted, or locally mocked feature as deployed and operational.

## 6. Mandatory change gates

Before implementation:
1. inspect existing code, migrations, data ownership, RLS, and tests;
2. identify reusable functionality and avoid duplication;
3. state exact files/components and risk;
4. define acceptance tests and rollback strategy;
5. request owner approval for scope that changes behavior, schema, privacy, cost, or production.

After implementation:
1. report every changed file and migration;
2. run relevant unit, integration, security, and build tests;
3. verify the deployed behavior separately from build success;
4. provide commit/PR references and deployment URL/status;
5. stop on unexpected schema, permission, production-data, or cost impact.

No document in this folder grants permission to bypass these gates.
