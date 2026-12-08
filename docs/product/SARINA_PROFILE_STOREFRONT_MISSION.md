# SARINA — Profile & Storefront Experience Mission
**Document role:** Owner-directed implementation brief for the first profile and marketplace storefront workstream  
**Status:** Ready for execution on the approved work branch  
**Created:** 2026-12-08  
**Repository:** `ahmaddavoodico-stack/SARINA`

## 1. Mission

Upgrade the existing SARINA profile and marketplace experience into a polished, connected professional and commercial ecosystem.

This is **not** a new product discovery or architecture exercise. SARINA's vision, user groups, marketplace direction, core sections, and database foundation are already defined. The task is to complete, correct, connect, streamline, and visually elevate the implementation that exists.

The owner-approved delivery principle is the **80% rule**: deliver a coherent, useful, attractive, working first version that achieves roughly 80% of the intended experience. Do not block delivery pursuing perfection. Record remaining refinements as a short, prioritized follow-up list.

## 2. User experience outcome

A buyer discovers a product in the marketplace, opens its detail page, understands the offer and seller, then selects the seller/storefront identity and enters that seller's dedicated storefront. From there, the buyer can discover other relevant products and services from the same seller.

This should feel as seamless and familiar as moving from a social post to its author's profile, but designed for credible agricultural and professional commerce—not copied as a generic social network.

The profile is also the owner's own preview: when a user taps their username/profile entry, they should see the same public-facing profile that other permitted visitors see, not be sent directly into a raw edit form. The owner may enter a simple edit mode from that preview.

## 3. Required connected journey

Implement and verify the following journey using existing routes, components, records, and permissions wherever possible:

1. Marketplace discovery/listing.
2. Product card.
3. Product detail page.
4. Seller identity link on the product detail.
5. Seller storefront / public profile.
6. Other active and approved products or services from that seller.
7. Follow/unfollow where the existing follow capability supports it.
8. Contact/inquiry through the existing SARINA conversation system, retaining product/seller context and respecting permissions.

Navigation should be reversible and intuitive. Preserve useful context when returning from a storefront to a product or marketplace listing.

## 4. Profile and storefront information architecture

Use one coherent profile/storefront foundation with role-aware content—not three disconnected systems.

### Shared identity layer
- Profile image / brand mark and display name.
- Username or public identity, where supported.
- Concise introduction and relevant professional identity.
- Region / operating area, subject to the owner's disclosure settings.
- Follow/follower information, only where supported by existing data and permissions.
- Clear, restrained actions appropriate to the viewer: follow, contact/inquire, view products/services.
- A clear distinction between public information and private account information.

### Farmer / producer storefront
Prioritize information SARINA already knows:
- Farm/producer identity and approved region.
- Products and harvest/offer listings.
- Product characteristics, quality, and provenance only when supported by recorded or verified evidence.
- Available quantities, season/availability, and offer details when already represented in canonical records.
- Relevant farm story, production approach, or achievements only when supplied or reliably recorded.

Do not expose precise farm coordinates, private farm records, personal contact details, or restricted operational information by default. Public disclosure must follow existing consent and authorization rules.

### Specialist profile
- Professional title and areas of expertise.
- Verified qualifications/certificates where available.
- Services and relevant achievements.
- Public professional activity only where supported and permitted.
- Appropriate contact/collaboration entry points.

### Company / supplier storefront
- Brand/company identity and concise introduction.
- Approved product/service catalog.
- Relevant categories, certifications, and business details when verified and permitted.
- Clear path to contact/inquiry.

### Seller storefront content
The storefront should make it easy to discover more from the same seller. Show a curated, responsive grid/list of that seller's active, approved, publicly visible products/services. Do not show rejected, draft, private, suspended, or otherwise unauthorized listings.

## 5. Low-effort profile completion — SARINA does the work

Minimize questions and forms for farmers, specialists, and companies.

- Reuse existing profile, farm, crop, product, organization, specialist, certification, and activity records.
- Populate profile sections automatically from existing canonical data when disclosure is permitted.
- Do not ask users to re-enter facts already recorded.
- Ask only for missing information that materially improves the storefront or is required for a specific action.
- Prefer a small inline edit experience over long forms.
- Make optional sections genuinely optional.
- Let users preview the public result before saving/publishing changes.
- Never fabricate quality grades, certifications, production claims, location precision, availability, or achievements. Distinguish verified data, user-provided statements, estimates, and missing information.

## 6. Visual and interaction direction

Act as a senior product architect and premium digital storefront designer.

Target feel:
- Premium, elegant, contemporary, trustworthy, and calm.
- Strong visual hierarchy and generous breathing room.
- Excellent product photography placement and consistent image ratios.
- Restrained SARINA green/gold identity; avoid oversized green headers and dated dashboard/card styling.
- Refined typography, spacing, alignment, and responsive layouts.
- Mobile-first Persian RTL quality, while preserving existing language support.
- Clear empty, loading, error, and unavailable states.
- Subtle, purposeful transitions only when they improve orientation.
- Accessible contrast, tap targets, and readable product information.

Avoid:
- Generic social-media clones, engagement bait, endless feed patterns, decorative clutter, oversized statistics, excessive badges, and unnecessary menus.
- Making every profile look identical regardless of role.
- Requiring the seller to manually design or populate every section.
- Replacing working components merely for stylistic preference.

The storefront should be attractive enough that established professional stores and suppliers would regard joining SARINA as an upgrade to their commercial presentation.

## 7. Implementation constraints and boundaries

Before coding, inspect the actual repository implementation and current database migrations/types/policies. Then implement the best safe version using existing foundations.

- Work only on `feature/farmer-portal-foundation`.
- Do not create another branch.
- Do not merge to `main`.
- Do not deploy to production.
- Do not introduce a new table, migration, RPC, API, storage bucket, or parallel identity/catalog/follow system unless a concrete missing capability is proven. If a schema or security gap is found, document it and stop that part for owner review.
- Do not change payment, checkout, settlement, escrow, order commitments, or contract lifecycle.
- Do not weaken RLS, storage rules, role checks, or disclosure permissions to make the UI work.
- Use the existing centralized SARINA conversation experience for buyer/seller contact; do not create a parallel chat.
- Avoid new paid services, APIs, or dependencies unless essential and explicitly approved.
- Preserve current working flows and unrelated user data.
- Do not modify production data or secrets.
- If a requirement cannot be safely completed with the existing schema, deliver the rest and report the blocker rather than inventing infrastructure.

## 8. Efficient execution plan for a limited work window

Use one focused work session and avoid unnecessary back-and-forth.

### Step A — Fast evidence-based reconnaissance
Inspect:
- Current profile entry point and edit flow.
- Existing public/private profile rendering and routes.
- Product cards and product detail.
- Seller identity linkage and storefront routes.
- Existing marketplace catalog and approval lifecycle.
- Follow/follower implementation, if present.
- Central conversation entry points and context handling.
- Relevant database migrations, generated types, queries, RLS policies, and storage rules.
- Existing responsive design system and reusable components.

Do not produce a long general audit. Record only the exact files, existing capabilities, blockers, and implementation decisions needed for this task.

### Step B — Implement the coherent 80% version
Prioritize in this order:
1. Make the user's own profile entry open the public-facing profile preview.
2. Add a clear, simple owner-only edit entry from that preview, reusing existing update logic.
3. Make product details link to the correct seller identity/storefront.
4. Build a polished role-aware seller storefront using existing records.
5. Show other active, approved, publicly visible products/services from the same seller.
6. Connect follow and contextual contact/inquiry where existing capabilities are ready.
7. Polish mobile RTL layout, visual consistency, and loading/empty/error states.

If time or implementation constraints require reducing scope, complete items 1–5 cleanly before optional enhancements.

### Step C — Verify
Run relevant lint, type-check, tests, and production build scripts available in the repository. Add or update focused tests for routing, seller ownership/linkage, visibility filtering, and role-aware display where practical.

Manually inspect key responsive layouts if the available environment supports it. Do not claim a visual/device test was performed if it was not.

### Step D — Commit and report
Commit the finished work to `feature/farmer-portal-foundation` and push it so the owner and the connected reviewer can inspect the exact changes in GitHub.

Return a concise report containing:
- What was implemented (completed / partial / blocked).
- Exact changed file paths.
- Commit SHA and branch.
- Tests/build commands and actual outcomes.
- Any schema/security issue discovered (do not silently work around it).
- Remaining refinements, ranked by value.
- Any manual test still needed.

Do not spend the limited session on a lengthy narrative or speculative redesign. Leave the repository in a clean, reviewable state.

## 9. Definition of done — 80% milestone

The first milestone is accepted when:
- Tapping one's own profile identity opens a polished public-facing preview.
- The owner can reach a simple edit mode without losing the profile context.
- A buyer can navigate from a marketplace product to its seller's storefront.
- The storefront presents the seller's identity and other eligible products/services.
- Public/private data boundaries and existing authorization remain intact.
- The experience is coherent and usable on mobile in Persian RTL.
- Existing relevant checks pass, or failures are explicitly reported.
- Work is committed to the approved work branch; no merge or production deployment has occurred.

## 10. Product principle

**SARINA should build the storefront for the user from information it already knows. The user should only confirm, complete, and control what is shared.**

A product is not an isolated listing. It is an entry point into the trusted identity, catalog, and professional world of its producer or seller.


## 11. Owner clarification — public storefront, authenticated interaction
**Owner-confirmed product rule (2026-12-08):** The marketplace and seller storefront are public-facing discovery surfaces. Anonymous visitors may inspect published products, reasonable product details, seller identity, seller storefronts, and other published offerings. The purpose is to let buyers assess the offer and seller before joining SARINA.

Authentication is required for actions that create direct interaction or commercial commitments. Anonymous visitors must not be able to:
- Send a message to a registered SARINA user or seller.
- Start a seller conversation or inquiry thread.
- Submit a quotation request or negotiation message.
- Add items to a personal cart or initiate an order/purchase.
- Use follow/favorite or other account-bound actions where an authenticated identity is required.

For these actions, show a clear, friendly sign-in/registration prompt instead of a dead disabled control. Preserve the product and seller context through the authentication handoff where the existing routing supports it.

Security implementation requirements:
- Enforce authenticated identity and ownership/role checks server-side for all message, quote, cart, order, and other write paths. UI gating alone is insufficient.
- Public reads must remain limited to published/approved records and explicitly public fields. Never expose private contact details, account data, precise farm coordinates, private farm records, or restricted documents.
- Do not make all seller or farm tables public merely to support storefront rendering. Use the existing approved public projections, views, or narrowly scoped functions where available.
- Public-share functions with SECURITY DEFINER may remain callable by anonymous visitors only when their explicit output is appropriate for public product discovery and excludes private fields. Review their exact returned columns and execution safeguards; do not block public product sharing merely because it is anonymous.
- Do not introduce a blanket rule that hides seller identity or product detail from anonymous visitors. The owner has explicitly approved public discovery and seller visibility.
- Do not alter RLS, grants, functions, migrations, or production data without a separate explicit owner approval after presenting the exact proposed change and its impact.

This section supersedes any earlier interpretation in this mission that would require registration to view seller identity, storefronts, or ordinary published product details. The registration gate applies to interaction and account-bound commerce actions, not to viewing the public marketplace.


## 12. Implementation progress — 2026-12-08
The following frontend changes have been committed to `feature/farmer-portal-foundation` only:
- Added a public marketplace entry route at `?marketplace=public`; anonymous visitors can browse published product listings without querying the private seller table.
- Anonymous product detail opens the existing `get_marketplace_public_share_card` projection. Catalog-product detail can navigate to a seller storefront filtered by the product's `seller_id`; the seller label comes from the approved public share-card function.
- Added clear registration/login prompts for anonymous cart, quote, and buyer-workspace actions. No anonymous message, quote, or purchase write was added.
- Added an owner-facing farmer profile preview as the default profile view, with a same-page edit toggle. The preview omits phone, email, farm documents, and precise location. The farm summary query is scoped to the signed-in owner.

Limitations still requiring follow-up:
- The profile preview is currently the signed-in farmer's owner preview, not yet a shareable public profile URL or a role-aware storefront for specialists and companies.
- The seller storefront navigation currently covers published catalog products. Farmer produce-offer cross-listing needs a safe public seller identifier in the existing public projection or a separately approved database change.
- The public catalog relies on the existing anonymous RLS policy for published products and the existing public share-card RPC. This implementation did not change database grants, RLS, functions, migrations, storage policies, or production data.
- Server-side authorization for every authenticated write path remains subject to the separate Supabase privilege/policy audit; frontend prompts are not a substitute for RLS/RPC authorization.
- GitHub Actions build for the latest code commit is still running; do not treat this implementation as build-verified or production-ready until it completes successfully and manual mobile/browser checks are performed.

No merge to `main` and no production deployment were performed.
