# SARINA — Current Project Status
**Document role:** Evidence-based snapshot and audit starting point  
**Snapshot date:** 2026-12-08  
**Repository:** `ahmaddavoodico-stack/SARINA`  
**Inspected branch:** `feature/farmer-portal-foundation`  
**Inspected Git tree SHA:** `ecf1872e5bf180ad1a893a47aa0f35771fed9ca1`

> This is a bounded repository/document inspection, not a complete source-code, live-database, browser, or production audit. Status labels below deliberately separate evidence from assumptions.

## 1. Repository access and baseline

**Verified in this session**
- Repository: `ahmaddavoodico-stack/SARINA`.
- Visibility: public.
- Default branch: `feature/farmer-portal-foundation`.
- GitHub connector permissions reported: pull and push (also maintain/admin for the connected account).
- The inspected tree contains frontend source, documentation, GitHub Actions workflows, Supabase migrations/tests, and Vercel configuration.
- The repository contains the existing documents listed below; this snapshot was created on the default branch.

**Important access distinction**
GitHub connector access to repository contents does not prove that a separate Claude execution container can clone the repository or has shell/network access. Claude Project Knowledge access, local clone access, and write/deploy permissions are separate capabilities and must be tested separately.

## 2. Application and PWA

**Documented**
- `README.md` describes a React + TypeScript + Vite frontend, Persian-first RTL responsive workspace, Supabase Auth, manifest/icons, mobile install prompt, installation guidance, and offline shell caching.
- `src/PwaInstall.tsx` contains a client-side install/share component. It listens for `beforeinstallprompt` and `appinstalled`, checks standalone display mode, and shows manual Android/iOS instructions when no prompt event is available.
- `docs/PWA_ICON_STANDARDIZATION_TEST_PLAN.md` records icon/manifest/service-worker changes and explicitly leaves deployed HTTP/MIME checks, build checks, and real-device tests pending at the time of that document.
- `.github/workflows/pwa-build.yml` defines a PWA build workflow. Its actual latest run/result has not been verified in this snapshot.

**Not yet verified**
- Current deployed manifest response, icon URLs, MIME types, cache headers, service-worker scope and runtime registration.
- Whether the current production deployment contains the same files/commit as the inspected branch.
- Android Chrome install eligibility, browser prompt behavior, installation completion, standalone launch, update recovery, and device-specific failures.
- Whether the reported user problem is a failed file download, missing browser install option, failed PWA installation, app launch failure, or stale cached app.

**Initial diagnostic requirement**
Do not assume the issue is a missing install button. Reproduce the exact user journey on the deployed HTTPS origin and inspect manifest, service worker, browser console/network errors, installability criteria, Vercel response headers, and Android device/browser details. Distinguish PWA installation from downloading a native APK.

## 3. Marketplace and professional ecosystem

**Verified repository evidence**
- Product design and readiness documents exist under `docs/product/`, including:
  - `SARINA_MARKETPLACE_DESIGN.md`
  - `SARINA_MARKETPLACE_READINESS_AUDIT_FA.md`
  - `agricultural-marketplace.md`
  - `marketplace-commerce-mainline-rollout.md`
  - `specialist-storefront-workstream.md`
- Marketplace UI components exist, including `MarketplaceWorkspace.tsx`, `MarketplaceBuyerWorkspace.tsx`, seller-review workspaces, and `MarketplaceShareCard.tsx`.
- The inspected migration tree contains marketplace seller, buyer, offer, messaging, RLS, review, and public-share-card migrations, plus marketplace regression tests.
- `docs/FARMER_SPECIALIST_CHAT_COMPLETION_WORKSTREAM.md` documents a separate human farmer–specialist communication workstream and its security/acceptance boundaries.

**Not yet verified**
- Which marketplace, seller storefront, buyer, profile, following, professional feed, and centralized-chat features are complete in the currently deployed UI.
- Whether current database migration state matches every migration in this branch.
- End-to-end role/ownership/RLS behavior in the live Supabase project.
- Whether buyer/seller threads are fully integrated into one central inbox or remain separate entry points.

**Audit requirement**
Reconcile current source, migration history, live database, UI routes, and existing product documents before proposing new tables, routes, or duplicate chat systems. Treat product vision as approved direction, not proof that each capability is implemented.

## 4. Farm Scene Engine and spatial collaboration

**Verified repository documentation**
- `docs/3d/SARINA-FARM-SCENE-ENGINE-ADOPTION.md` records owner approval to adopt a reusable internal engine subject to source-package audit.
- It explicitly prohibits replacing the current renderer, applying migrations, changing production data, or deploying before archive verification and integration tests.
- It identifies existing spatial foundations and a farmer–authorized-specialist shared annotation workflow.

**Not yet verified**
- Receipt and integrity of the exact `SARINA_Farm_Scene_Engine_v2.zip` source archive in this environment.
- Engine package build, browser/WebGL rendering, real mobile performance, adapter compatibility, and end-to-end annotation round-trip.
- Any production adoption.

## 5. Other platform areas

The tree includes substantial documentation and implementation artifacts for farmer/specialist workflows, agricultural productivity, language support, organization governance, institutional services, voice, spatial data, and AI-agent operations. Their presence does not establish that each workflow is complete or production-verified.

## 6. Current blockers and risks

1. **PWA diagnosis incomplete:** no reproducible Android install failure or live response inspection is included in this snapshot.
2. **Claude access ambiguity:** the repository is selected in Claude Project Knowledge, but an actual file-read test and separate execution-container access test are still pending.
3. **Branch/document drift:** some legacy documents refer to older branches or historical states. Use the owner-approved current branch policy in `SARINA_ARCHITECTURE.md`; reconcile conflicts before acting.
4. **Source vs deployment drift:** never assume the default branch, latest Vercel deployment, and live production are identical without matching commit IDs.
5. **Feature status uncertainty:** marketplace and communication documents describe both plans and historical implementation. Verify current runtime behavior before labeling features complete.

## 7. Next evidence to collect

- Claude Project Knowledge read test for this file and `README.md`; separately record whether Claude can use shell/clone or only read connected files.
- Current Vercel production deployment metadata and commit SHA.
- Live responses for `/manifest.webmanifest`, service-worker script, and every declared icon.
- Android device model, Android version, Chrome version, exact steps, and exact error/absence observed.
- Current Supabase migration status and targeted RLS/security tests (read-only until separately approved).
- Feature-by-feature marketplace and chat audit with exact source paths and reproducible test evidence.

## 8. Update protocol

Update this file only when new evidence is collected. Add a dated audit note with source/commit, environment, exact test, result, and limitations. Do not silently turn an inference into a verified fact.
