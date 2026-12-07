# SARINA Marketplace & Agricultural Trade Design
**Status:** Approved product direction — implementation baseline  
**Recorded:** 2026-12-01  
**Repository branch:** main

## 1. Product intent

Build a farmer-first marketplace that shortens the distance between agricultural need and a suitable supplier, and between a farmer's harvest and a qualified buyer. The experience follows SARINA's principles: human first, complexity at the core, simplicity for the user, accurate decisions, and execution responsibility.

Core UX principle: **fewest menus, most capabilities, shortest path to action**. Do not add a new menu if an existing workspace or SARINA assistant can expose the capability without hiding it. Removing a menu must never remove its underlying function, data, ownership, or permissions.

## 2. Marketplace domains

Keep three connected but distinct capabilities:
1. **Storefront** — discover and select products/services; seller catalog and product detail.
2. **Conversation** — messages, inquiries, negotiation and buyer/seller coordination in SARINA chat.
3. **Market intelligence** — buyer/seller matching, market research, response analysis and next-step recommendations.

They share product, farm, organization and conversation records; they are not one overloaded screen or one confusing menu.

## 3. Farmer purchasing journey — Phase 1

- Present products from eligible companies/suppliers, ranked by the farmer's real needs.
- Use available farm profile, crop, water/soil context, expert recommendations and SARINA guidance to improve relevance. Clearly distinguish verified facts from inferred relevance.
- Show a visually rich, trustworthy storefront and concise product details: purpose, specifications, seller identity, availability, price where supplied, delivery/service conditions and evidence-backed claims.
- Allow a farmer to add/remove/update items in a persistent cart and review the cart.
- **Phase 1 stops at the cart.** No checkout, payment initiation, payment gateway, settlement, escrow or financial commitment is activated in this phase.
- Seller eligibility is limited to approved companies/suppliers. Government and support organizations are not ordinary marketplace sellers.

## 4. Farmer-to-buyer produce journey — Phase 2

Create a traceable produce offer from existing farm and crop records rather than asking the farmer to re-enter known information. The draft catalog may include:
- crop/product and variety;
- farm/producer identity with the farmer's chosen disclosure level;
- area/volume estimate and its confidence/source;
- expected harvest window and expected readiness date;
- quality/grade information only when evidenced;
- storage, sorting, packaging and handling capabilities;
- available test results, certificates and standards;
- photos and product story;
- offer status and last verification date.

Support **pre-harvest offers** so buyers can plan packaging, grading and logistics before harvest. Keep expected availability, ready-for-packaging and ready-for-delivery as distinct states. Estimates must never be presented as guaranteed stock or confirmed delivery.

The farmer reviews and approves the catalog, quantity/availability assumptions, price/quote approach, buyer-facing disclosures and contact permissions before external outreach.

## 5. Buyer discovery and matching

- Prioritize suitable buyers already registered in SARINA and route catalogs to their buyer workspaces.
- Match on crop/variety, geography, volume, timing, grade, packaging, certifications, logistics and buyer requirements.
- For buyers outside SARINA, Manus may research market prospects and verified public contact channels, then prepare a proposed outreach list and message.
- External email/phone outreach must be sent only through a SARINA-controlled, authorized communication integration, after farmer opt-in and approval of the catalog, message scope and permitted channel. Do not assume Manus itself can send messages.
- Capture replies from connected channels into the relevant SARINA conversation and link them to the produce offer and farm record. If inbound synchronization is not technically available, disclose that limitation and provide a safe manual handoff rather than claiming automatic ingestion.
- Include an inviting buyer message emphasizing direct access to the farmer/producer, traceability and product information. Invite buyers to join SARINA for easier communication and richer product understanding.
- Manus analyzes buyer replies and recommends concise next steps in the user's language. The farmer remains in control of commercial decisions and commitments.

## 6. Standards, testing and export readiness — Phase 3

Maintain a curated directory of relevant service providers:
- accredited laboratories and sampling services;
- certification and inspection bodies;
- grading, sorting and packaging providers;
- cold-chain, storage and logistics services;
- export documentation and specialist support.

For each buyer requirement, compare the requirement with verified farm/product evidence, identify gaps, and present suitable providers and a clear process. If the farmer chooses to proceed, create an appropriately scoped task in the farmer's weekly plan, with owner, due date, dependencies and progress tracking. Do not create obligations without farmer consent.

Qualified providers may later participate in SARINA through a governed institutional/service-provider relationship. They are not automatically ordinary product sellers. Build an evidence-based institutional knowledge base for the small number of key bodies and their services, scope, geography, accreditation and contact channels.

## 7. Roles and responsibility boundaries

- **SARINA platform:** identity, permissions, catalog lifecycle, storefront, cart, conversations, audit trail, consent, task coordination and controlled communication.
- **Manus:** market research, buyer discovery, fit analysis, response interpretation and draft recommendations. It does not make binding commitments or bypass SARINA permissions.
- **Farmer:** validates produce facts, approves disclosures and outreach, sets commercial terms and decides whether to proceed.
- **Specialist:** verifies technical/agronomic or quality facts within their competence; does not make the farmer's commercial decision.
- **Companies/suppliers:** manage their approved seller profile, product listings, stock/availability and seller responses.
- **Buyer:** states requirements, reviews offers, requests information/quotes and negotiates.
- **Standards/service providers:** provide scoped testing, certification, packaging, grading, logistics or export services.

## 8. Data integrity, privacy and security

- Reuse canonical farm, crop, user, company, product and conversation data; avoid duplicate entry and parallel sources of truth.
- Apply role- and ownership-aware RLS to every exposed table. Authenticated status alone is not authorization.
- Never trust user-editable metadata for role authorization. Use authoritative role/profile records and verified approval status.
- Keep external contact details and communication consent scoped and auditable. Never expose a farmer's private identity or contact information to buyers without the farmer's selected disclosure and consent.
- Store source/evidence and verification status for claims in catalogs. Mark estimates, unverified data and AI-generated text clearly.
- Preserve audit history for catalog approval, edits, external outreach consent, message dispatch, buyer replies and commercial status changes.
- Manus and other AI agents may draft and recommend; trusted SARINA services enforce permissions and perform authorized actions.

## 9. Delivery phases and boundaries

### Phase 1 — supplier store to farmer cart
1. Audit existing marketplace code, tables, RPCs, RLS and seller eligibility.
2. Reuse and repair existing implementation where sound.
3. Build/finish company seller storefront and product detail.
4. Build farmer needs-based product discovery.
5. Implement persistent cart and cart review.
6. Verify role access, seller approval, ownership, stock/price display and mobile usability.
7. Keep checkout/payment/settlement disabled.

### Phase 2 — farmer produce catalog and buyer matching
1. Build farmer produce offer/catalog from farm records.
2. Add pre-harvest availability states and farmer approval.
3. Match with registered SARINA buyers and route catalogs to buyer workspaces.
4. Integrate Manus as research/analysis/recommendation, not an authority.
5. Add consent-gated external buyer outreach and authorized inbound message capture.
6. Keep all negotiations in SARINA conversations and link them to offers.

### Phase 3 — standards and export readiness
1. Curate service-provider and standards directory.
2. Map buyer requirements to farm/product evidence and gaps.
3. Offer providers and create weekly tasks only with farmer consent.
4. Onboard selected providers under institutional governance.

### Phase 4 — transaction completion (separate approval required)
Order confirmation, contracts, payments, settlement, escrow, refunds, delivery obligations and financial reconciliation require a separate architecture, risk review and explicit approval. They are out of scope for Phase 1.

## 10. Acceptance criteria

- The farmer can find relevant approved supplier products with minimal navigation.
- A farmer can add, update and remove cart items and see a reliable cart summary.
- Unauthorized roles cannot create seller listings or view/manage another user's cart.
- Government/support organizations cannot act as ordinary sellers unless a future explicit governance decision changes this.
- No payment or checkout action is exposed or invoked in Phase 1.
- Catalog claims distinguish verified facts from estimates and AI-generated suggestions.
- Buyer outreach is consent-gated, auditable and routed through SARINA-controlled channels.
- The experience is responsive, Persian/RTL-ready and usable on low-bandwidth mobile devices.
- Existing farm/product/conversation data is reused wherever possible.

## 11. Implementation rule

Before creating a table, route, menu or component, inspect the existing implementation and reuse sound structures. Make changes on `main` for the current delivery workflow. Do not deploy or claim production readiness until the production build is READY, the production alias is attached to the exact deployment, and alias read-after-write verification succeeds.


## 12. Repository and live-system audit (2026-12-01)

### Existing implementation confirmed
- The original marketplace is already present in `src/components/MarketplaceWorkspace.tsx`, with buyer/cart behavior in `MarketplaceBuyerWorkspace.tsx`.
- Company sellers already have an organization portal entry point through `OrganizationPortal.tsx` → `CompanyStoreWorkspace.tsx` → `SpecialistStoreWorkspace.tsx`, and the seller profile is gated by active approved organization membership.
- The live database contains the marketplace catalog, categories, sellers, cart, orders, quote requests, buyer/seller conversations, sales leads/tasks, trade routes, cost models and export checklist objects.
- Live category catalog: 9 active `company_supplies` categories and 5 active `farmer_products` categories.
- At audit time, live counts were zero for sellers, products, cart items, orders and quote requests; no commercial test records were created.
- Company storefront and product creation are already available to eligible organizations. Product publication remains subject to seller verification and regulatory controls.

### Phase 1 implementation adjustments
- Farmer storefront now opens on company supplies only; farmer produce listing is held for the later Manus-led produce-to-buyer flow.
- The farmer marketplace workspace exposes catalog and cart, not a direct farmer produce store tab.
- Cart review supports quantity changes and removal. Checkout/order creation and payment actions are not exposed in the Phase 1 buyer UI.
- Quote inquiry remains a separate pre-transaction conversation path; it does not create an order or collect payment.
- No payment provider, checkout, settlement or financial action was activated.

### Security correction applied
- Live marketplace child-record RLS policies were audited against their parent relationships.
- Seller identity matching is now explicit in policies for product-linked observations, external links, service needs, sales leads/tasks, trade routes, trade cost models and trade checklist items.
- In particular, sales tasks must now reference a lead belonging to the same seller; the prior policy did not explicitly enforce that relation.
- Migration recorded in Supabase as `20261201182631_marketplace_parent_seller_rls_integrity` and mirrored in the repository.

### Current verification boundaries
- The current Vercel deployment history contains failed builds from the earlier marketplace edits. A subsequent TypeScript build also exposed a pre-existing unused declaration in `ExpertDashboard.tsx`; that unused declaration has been removed. A fresh production build must still complete before deployment.
- No authenticated browser test has yet been performed for farmer cart operations or company product publication.
- The cart phase must be tested with actual farmer and organization accounts before the storefront is considered ready.


### Remaining Phase 1 work — explicitly not yet complete
- The storefront is currently scoped to approved company/supplier products, but ranking by the farmer's live farm profile and approved expert/SARINA recommendations is still pending. The current catalog uses category and text filters; it must not be described as fully personalized yet.
- Company product entry currently supports basic listing fields. Structured crop compatibility, intended use and supported-need metadata should be added before implementing reliable farm-to-product matching.
- The current live database has no seller/product/cart test records, so end-to-end behavior still needs authenticated farmer and approved-company accounts.
- The last available Vercel build reached TypeScript and reported one unrelated unused variable in `ExpertDashboard.tsx`; that declaration was removed. A new Vercel deployment could not be started because the Vercel API returned HTTP 402 for the free daily deployment limit (over 100 deployment API calls; retry after 24 hours). No production alias was changed.

### Separate project-wide security observation
- Supabase security advisors report `public.spatial_ref_sys` with RLS disabled. This is a project-wide PostGIS-related issue, not introduced by the marketplace work. It was intentionally not changed because enabling RLS without a reviewed access policy may break legitimate PostGIS access. It requires a separate security decision and remediation plan.

- The order-creation and order-cancellation RPCs have also been revoked for `authenticated` clients during Phase 1. This closes the direct-RPC path to order creation and stock reservation; re-enabling requires a separately approved transaction/payment release.

- Seller governance was tightened: only active owner-members of organizations typed `company` or `supplier` are returned by the company-store organization selector and pass the company seller ownership check. Public `company_supplies` listings are restricted to verified `company` seller profiles. Public/support bodies, laboratories, research centers and buyer organizations are not ordinary company-supplies sellers.


## 13. Farm-aware company product matching (2026-12-01)

### Data contract
- No new marketplace table was necessary for this step. The existing `marketplace_products.specifications` JSONB field stores two optional seller-declared arrays:
  - `compatible_crops`: crop names/labels the company says the product supports.
  - `support_topics`: agronomic needs or use cases the company says the product supports.
- Company product create/edit forms now capture these fields as comma-separated terms. Existing products with empty specifications remain valid and continue to appear in the catalog.
- The farmer catalog reads only farms owned by the current SARINA profile, active/planned crop cycles for those farms, crop labels/variety labels and crop-catalog common/local names.
- It also reads only `expert_recommendation_actions` with `status='approved'` for those same farm IDs. It does not use unreviewed AI suggestions or recommendations awaiting specialist approval.

### Matching behavior
- Products with an exact/contained crop-label match are prioritized first.
- Products whose seller-declared support topic appears in an approved expert recommendation are also prioritized.
- Crop match contributes more weight than support-topic match; a product can receive both.
- The catalog remains visible even when there is no match; unmatched products are not hidden.
- A match badge is accompanied by a crop label or by a note that the product relates to an approved specialist recommendation.
- These are transparent text-based matching signals, not an agronomic safety certification, expert endorsement, or automated diagnosis. Seller-entered compatibility is explicitly labeled as seller-provided information.

### Current data readiness
- Live database audit found 1 farm, 0 crop-cycle records, 0 approved expert recommendation actions, and 0 published company-supply products at the time of this implementation.
- Consequently, the matching code and data paths are implemented, but no real live product-to-farm match can yet be demonstrated. The first complete end-to-end verification requires an active crop cycle, an approved expert action (if recommendation matching is to be tested), and a published product entered by a verified company with compatibility metadata.
- No new database migration was required; existing farm ownership RLS and expert-recommendation participant RLS are used.


### Deployment status after farm-matching implementation
- Vercel produced a `READY` production-target deployment for commit `0272df93807205bec12bacb32ab148f3ec57d420`. Its deployment has no aliases, so it is not the live custom-domain release.
- The subsequent source commits adding crop-catalog fallback, UI styles, seller-side product metadata review, documentation and tag delimiter handling are on `main`, but no deployment was created for the latest commit.
- Vercel reports the latest commit's check as `failure` with `upgradeToPro/build-rate-limit`; a direct deployment request returns HTTP 402, resource `api-deployments-free-per-day`, retry after 24 hours.
- The custom production domain `sarina-two.vercel.app` remains attached to the earlier production deployment (commit `9849b0fd834fac529fd2baea93a8f4e0cd05dbb1`). No alias was changed. Do not treat the READY no-alias deployment as the current production release.


## 14. Phase 2 implementation baseline (2026-12-01)

### Implemented in source and database
- Added `marketplace_produce_offers`, linked to the farmer's canonical `farms`, `crop_cycles`, existing farmer seller profile and `marketplace_products` record. Farmer offers are separate from supplier storefront listings.
- Added distinct availability states: `pre_harvest`, `ready_for_packaging`, and `ready_for_delivery`. Estimated volume carries source and confidence; the product inventory remains null and price is quote-based so a pre-harvest estimate is not presented as confirmed stock.
- Added farmer-controlled approval and disclosure fields. Public projection now exposes only the approved offer fields and applies the selected disclosure level; farm, crop-cycle and seller identifiers are not included in the public view.
- Added `marketplace_buyer_requirements` for active company/supplier/buyer organization members. Buyer identity user IDs are not exposed in the public requirements view. Initial matching uses crop, variety, requested date and volume as transparent signals; it is not a guarantee or commercial commitment.
- Extended the existing `marketplace_conversations` and `marketplace_messages` path for produce-offer conversations. No parallel generic chat store was introduced. Produce conversations are surfaced in SARINA's existing floating chat under buyer messages.
- Added consent-gated external outreach drafts. A farmer must approve the text and channel before it is marked ready; the current UI supports manual copy/send and manual reply recording only. No email, SMS or WhatsApp provider has been connected, so automatic dispatch and inbound synchronization are not claimed.
- Added `marketplace_manus_offer_briefs`, containing only a minimized snapshot after explicit farmer consent. Manus MCP gateway (Edge Function version 5) now exposes `get_shared_produce_offer_brief`; `save_market_research_draft` can link a private draft using `produce_offer_id`. Manus still cannot contact buyers, publish listings or make commitments. Mission initiation remains an explicit Manus-side step; the in-app button prepares and copies the brief.

### Current verification boundaries
- Database migration `20261201203000_marketplace_phase_two_produce_market` and disclosure migration `20261201204500_marketplace_phase_two_public_offer_disclosure` were applied successfully.
- Supabase Edge Function `sarina-manus-mcp` is ACTIVE at version 4 after the scoped-brief capability was added. A fresh authenticated MCP read/save round-trip has not yet been performed.
- UI source has been committed to `main`; a fresh TypeScript/build and authenticated farmer/company role tests are still required. Do not treat this source commit as production release until the Vercel production alias is attached and read-after-write verified.
- Existing live records may still be empty. Functional matching requires at least one farm/crop cycle, an approved farmer seller profile, a published farmer offer, and an open buyer requirement from an active company/supplier organization.
- External channel automation remains pending provider selection, credentials, consent scopes and webhook verification. Manual handoff is the only supported path in this implementation.


### Live data readiness check (2026-12-01)
- Active farms: 1.
- Active/planned crop cycles: 0. The farmer produce form therefore waits for a crop cycle to be registered; it does not invent a crop or ask the farmer to re-enter an existing cycle.
- Active company/supplier buyer organizations: 0. The buyer-demand workspace is implemented but no eligible buyer account currently exists for end-to-end matching.
- Active farmer-product categories: 5.
- New phase-2 offers, buyer requirements, Manus briefs and external outreach records: 0 at the time of this check.
- Farmer produce seller profiles are isolated from any future farmer storefront profile and use a generic public label. Admin review receives the private account owner identity through the admin-only review RPC; public buyer views do not receive it.

- Farm-album photos remain private in `farmer-documents`. This phase currently accepts an optional product image URL; it does not copy private farm photos into a public marketplace bucket. A later image-publication step must obtain photo-level farmer consent and create a controlled public media asset.

- Buyer-side demand entry and matched published farmer offers are surfaced inside `OrganizationPortal`, not as a separate top-level navigation area. Active members of the buyer organization can participate in the associated produce conversation; the demand creator remains the recorded primary contact.

- Farmer-facing offer policy blocks `ready_for_delivery` until a harvest/inventory workflow exists, and blocks farmer self-assertion of `documented` or `specialist_verified` quality evidence. Current farmer claims remain explicitly `farmer_declared` or `not_provided`.
- External outreach consent is per message and revocable. Approval first enables the offer-level outreach flag; revocation disables it and closes unsent drafts/approvals. Already-sent external messages remain historical records and cannot be recalled.

- External outreach approval is additionally gated on a published offer and verified farmer seller profile. Pausing/closing an offer disables outreach and closes unsent drafts; historical sent messages remain available for reply logging.


### Private farm-photo publication with explicit consent (2026-12-02)
- Original farm photos remain in the private `farmer-documents` bucket and retain their existing farm-owner storage policies.
- A separate `marketplace-offer-media` public bucket contains only copies explicitly selected by the farmer for a specific produce offer. Each copy is linked to `marketplace_offer_media`, the source `farm_documents` row, the offer and its seller.
- Consent is photo-specific and offer-specific. The insert policy requires the authenticated owner of the farmer seller profile, the matching offer and source farm photo. A trigger makes identity/source fields immutable and permits only `consented -> published/revoked` or `published -> revoked`.
- Public-copy upload is allowed only after a consent record exists; publication state is allowed only after the object exists in the dedicated bucket. Revocation removes the public URL from the product catalogue, marks consent revoked, and deletes the copied public object. The private original is not modified.
- Farmer UI reads private album photos using short-lived signed URLs. The user must explicitly press the per-photo publication action; no album photo is copied or published automatically.
- The public bucket is intentionally readable, so only consented copies may ever be uploaded there. Do not put originals, private farm coordinates, documents, or unrelated album photos in this bucket.
- Migration: `20261202014500_marketplace_offer_photo_consent.sql`. The photo-copy UI is in `FarmerProduceMarketWorkspace.tsx`; deployment/build and authenticated role testing remain required.
