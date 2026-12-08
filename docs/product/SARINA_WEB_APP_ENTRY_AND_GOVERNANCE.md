# SARINA Web, App Entry & Project Governance
**Status:** Approved product direction; implementation in progress and production verification pending  
**Date:** 2026-12-08

## 1. Product decision

SARINA is one connected ecosystem with three user-facing surfaces:

1. **Public website** — discovery, trust-building, and acquisition. It must be accessible without authentication and indexable by search engines.
2. **Farmer experience** — after sign-in, a farmer lands in the farm workspace/dashboard. The marketplace is available from the farmer navigation as the market menu.
3. **Buyer experience** — after sign-in, a buyer lands directly in the marketplace workspace/dashboard.

A single identity/account may hold more than one role. Role-specific workspaces are different experiences over shared identity and shared marketplace data; they are not separate applications or duplicate accounts.

## 2. Public website purpose and audience

The website serves two acquisition paths:

- **Farmer path (phase-one priority):** explain that SARINA helps farmers understand their farms, improve productivity, work with specialists, reach markets, and improve income. The primary conversion is farmer registration and activation.
- **Buyer path:** attract search traffic to real product pages, show fresh/direct-from-producer value and fair pricing, establish trust through a real producer and farm origin, then invite the visitor to sign in to transact.

The website must not force app installation before a visitor can browse public pages or sign in. App installation is an optional convenience, not an authentication prerequisite.

## 3. Buyer journey

Search engine or public website → indexable product page → public seller/farm identity and safe product-origin details → sign-in/register prompt at a transactional action → buyer workspace in SARINA → cart/order/contact workflows according to authorization.

Public product and seller information may be visible to guests. Guest users must not be able to message, request quotes, add to cart, purchase, or perform other commercial interactions. Private farm coordinates, personal contact details, account data, private documents, and non-public farm records must never be exposed.

Only verified, real product data and substantiated claims may be displayed. Do not invent inventory, prices, certifications, organic status, quality claims, farms, or sellers. Use “organic” only when supported by valid evidence; otherwise use accurate terms such as fresh, local, or direct from producer.

## 4. Farmer journey

Public website → farmer value proposition → registration/sign-in → install/open SARINA (installation optional) → farmer workspace → conversational farm onboarding → farm file/map → productivity support and specialist collaboration → farmer chooses the marketplace from the farmer navigation to publish/manage products.

The website's phase-one messaging must make clear that SARINA exists to support farm productivity and farmer income, not merely to list products.

## 5. Authentication and app-installation principle

**Web authentication and dashboard access must work in a normal mobile or desktop browser without installing the PWA.**

The PWA manifest, service worker, and install prompt are progressive enhancements only. A missing beforeinstallprompt event, unsupported browser, dismissed install prompt, or failed installation must not block public website access, sign-in or registration, session restoration, role resolution, or access to the correct workspace after authentication.

Current source inspection on feature/farmer-portal-foundation found:
- index.html links /manifest.webmanifest;
- src/UpdateManager.tsx registers /sw.js in production;
- src/PwaInstall.tsx listens for beforeinstallprompt and provides installation guidance;
- Supabase client enables persistSession, autoRefreshToken, and detectSessionInUrl;
- src/App.tsx restores auth session using onAuthStateChange and getSession, then resolves SARINA identity and roles using is_sarina_admin, current_sarina_user_id, users, and user_roles.

This confirms that installation is not an explicit prerequisite in the inspected source. It does **not** prove that the deployed production build, every browser, role-resolution path, or live authentication configuration currently works. Diagnose the actual failure before changing code.

## 6. First technical workstream: browser entry and dashboard access

Priority zero, before building the public website:

1. Reproduce sign-in and post-login routing in a normal browser with no app installation.
2. Test an existing farmer account, an existing buyer-capable account (or controlled test account), and a multi-role account if available.
3. Separate failures into auth/session restoration; Supabase callback/deep-link handling; SARINA user identity lookup; role lookup/assignment and role selection; workspace routing/rendering; PWA/service-worker/cache behavior.
4. Verify refresh, direct URL open, sign-out/sign-in, and mobile browser behavior.
5. Confirm the correct landing destinations: farmer → farmer workspace; buyer → marketplace workspace.
6. Confirm that installation prompt failure or absence does not alter any of the above.
7. Implement only the evidenced fix, add appropriate regression checks, run the production build and relevant automated checks, and document the result.

Do not weaken authorization or bypass role/RLS checks to make the dashboard appear. A role-resolution error must remain distinguishable from an authentication error and must fail safely.

## 7. Target application routing

- Public routes: home, product detail, seller storefront, farmer/public profile where approved, category/search landing pages.
- Authentication routes: sign-in, registration, password recovery, callback handling.
- Authenticated farmer default: farmer workspace; marketplace reached through the farmer's market menu.
- Authenticated buyer default: buyer marketplace workspace.
- Multi-role account: one identity with an explicit, understandable role/workspace switch; do not create duplicate accounts.
- Deep links: after sign-in, return the user to the requested public product or intended transactional destination where safe and authorized.

The public website and authenticated app should share brand, identity, and marketplace data, while keeping public projections and private app data clearly separated.

## 8. Project governance

- Keep work on the existing development branch feature/farmer-portal-foundation.
- main is the release branch. No direct commits to main.
- Do not create additional branches unless the owner explicitly approves.
- Build, inspect, and test changes on the development branch first.
- Present meaningful changes and test evidence for owner review.
- Merge to main and deploy to the production domain only after explicit owner approval.
- Do not change Vercel project settings, production aliases, Supabase settings, secrets, database schema, grants, RLS policies, functions, storage policies, or production data without separate explicit approval.
- No database migrations or security-policy changes are part of the initial browser-entry investigation unless a demonstrated root cause requires them and the owner separately approves.
- Preserve the current production surface while the development branch is being validated.

## 9. Delivery sequence

**Phase A — Entry reliability (first):** browser auth, session restoration, role resolution, and correct workspace routing without installation.

**Phase B — Product architecture and documentation:** public website routes, farmer acquisition path, buyer SEO/product path, app workspace destinations, shared identity, and public/private data boundaries.

**Phase C — Public website MVP:** calm, mobile-first landing page combining Harvest-like farm storytelling with Nutrey-like product merchandising; real products only; farmer acquisition remains the phase-one priority.

**Phase D — Buyer conversion:** product/seller/farm pages, registration prompts at transactional boundaries, and buyer workspace routing.

**Phase E — validation and release:** test both journeys, accessibility/mobile performance, SEO metadata/indexability, privacy/security boundaries, then request approval for merge and production release.

## 10. Acceptance criteria

- A user can browse the public website in a browser without installing SARINA.
- A user can sign in or register from a browser without installing SARINA.
- A successful login restores the session and opens the correct workspace.
- A farmer lands in the farmer workspace and can navigate to the marketplace.
- A buyer lands in the marketplace workspace.
- A multi-role user can use both experiences without duplicate accounts.
- Public product pages are discoverable and contain only approved public data.
- Guests cannot perform commercial interactions.
- PWA installation is optional and its absence does not break web access.
- No unapproved production deployment, database mutation, or security-policy change occurs.

---
This document records the approved direction and work sequence. It is not evidence that the browser-entry issue has already been fixed or that the public website has been implemented.

## 11. Approved buyer access and checkout policy — 2026-12-08

**Owner-approved decision:** Buying must not require account registration or app installation. Registration is required for direct communication with a farmer; installing the app is optional and exists to make repeat use more convenient.

This section supersedes the guest-commerce restriction in sections 2, 3, and 10 wherever they conflict.

### Guest buyer (no account)
- May discover and browse public product pages, inspect approved product and public seller information, and view the seller storefront.
- May add products to a cart and complete a guest checkout without creating an account or installing the app.
- Must receive an order confirmation and a secure order reference/tracking path. Any necessary order-contact information is collected only at checkout and protected as private data.
- May not use direct chat, messaging, or other direct communication with the farmer.

### Registered buyer (web or app)
- Retains all browsing and purchasing capabilities.
- May access authorized communication with the farmer and manage their account and order history.
- Registration/account access must work in a normal browser; app installation is not required for communication access.

### App user
- The app is an optional convenience layer over the same account and marketplace, offering a more convenient experience such as faster access and supported notifications.
- Do not make installation a prerequisite for browsing, checkout, order confirmation, order tracking, or authenticated web communication.

### Security and implementation requirements
- Guest checkout must be implemented and authorized server-side; hiding or showing UI controls is not an authorization boundary.
- Validate price, stock/availability, seller status, shipping/delivery terms, and order totals on the server at checkout.
- Protect guest order access with an appropriately unguessable, scoped order reference or equivalent secure mechanism; do not expose other customers' orders.
- Keep personal contact details, payment data, private farm data, exact farm coordinates, and internal account information private.
- Payment processing and any required identity/consumer-law checks must follow applicable provider and jurisdiction requirements; do not assume guest checkout removes those obligations.
- No database schema, grants, RLS, payment-provider, or production configuration changes are authorized merely by approving this product policy. Design and present the implementation plan first; obtain separate approval for sensitive infrastructure or security changes.

### Updated buyer journey
Search engine → public product page → cart → guest checkout → secure order confirmation and tracking. At any point, the customer may optionally register to communicate with the farmer; they may optionally install the app for a more convenient experience.

The previous rule “guests cannot add to cart or purchase” is retired. The enduring rule is: **purchase is open to guests; direct farmer communication requires registration; app installation is optional convenience.**


## 12. Approved Manus catalog design and merchandising mandate — 2026-12-08

**Owner-approved direction:** Manus is responsible for helping design and prepare an attractive, professional, easy-to-use product catalog and product merchandising content for SARINA. The catalog must work as a practical buying interface, not merely as a collection of decorative product cards.

### Design principle

**Beauty attracts attention; structure builds trust; simplicity gets the buyer to the right product and purchase.**

### Catalog experience requirements
- Present a coherent, recognizable SARINA visual identity, using the established brand direction without allowing decoration to compete with product information.
- Use high-quality, genuine product imagery where available. Do not fabricate product photos, product attributes, certifications, quality claims, origin, seller identity, or availability.
- Establish a clear visual hierarchy: product image, concise product name, current approved price and unit, availability, key factual attributes, producer/seller identity, and a clear next action.
- Make it easy to scan and compare products. Use concise descriptions, readable typography, consistent spacing, meaningful categories, and useful search/filtering where supported by the actual catalog.
- Keep the path to the buyer's goal short: discover → understand → verify seller/product details → add to cart → checkout. Avoid unnecessary steps, confusing labels, intrusive popups, and decorative elements that obscure the purchase action.
- Design mobile-first and responsively, with accessible contrast, readable text, comfortable touch targets, and efficient loading.
- Product detail pages must provide enough verified information to support a confident decision while keeping secondary information organized and easy to find.
- Maintain consistency across catalog listings, product detail pages, seller storefronts, and campaign landing destinations.

### Manus responsibilities and boundaries
- Manus may research merchandising patterns, propose catalog structures, prepare product descriptions and visual/layout concepts, and create campaign-ready catalog presentations using approved public product data.
- Manus must treat SARINA's approved product records as the source of truth for product names, prices, units, stock, seller identity, and other factual attributes. It must not independently invent or alter these values.
- Manus may recommend improvements to product presentation and discoverability, but changes to live catalog records, pricing, inventory, seller data, checkout, or website production require the appropriate authorized workflow and owner approval.
- Draft designs and promotional material must be reviewed before publication. Public campaign links should point to the canonical, current SARINA product page, not an obsolete copy or a generic destination when a specific product page exists.
- Catalog design must support the approved buyer policy in section 11: guests can browse, add to cart, and complete checkout without an account or app; registration is needed for direct farmer communication; app installation remains optional.

This mandate approves the product and design direction. It does not mean that Manus has already generated or published a catalog, or that the live website/catalog implementation is complete.

## 13. Public product-page implementation — initial branch delivery

The first implementation slice is committed on `feature/farmer-portal-foundation` and is not yet merged or deployed.

- Public canonical paths are `/product/{product-id}` for catalog products and `/offer/{offer-id}` for public farmer offers. These routes render independently of the authenticated application entry and use the existing public share-card RPC as their data source.
- Product share links now use stable path-based URLs rather than query-string-only modal links.
- After the public record loads, the page sets a product-specific document title, description, canonical URL, Open Graph and Twitter metadata, and Schema.org Product structured data. Structured data deliberately omits unverified stock availability.
- `/sitemap.xml` is routed to a serverless sitemap handler that lists published catalog product IDs using the public Supabase REST interface when the required runtime environment variables are present. If the catalog endpoint is unavailable, the sitemap safely falls back to the public homepage.
- `robots.txt` allows public discovery and advertises the sitemap.

### Initial implementation validation

The initial client-rendered metadata layer remains as a browser enhancement. The server-rendered first-response layer is recorded in section 14 below. The implementation is committed to the development branch only and has not yet been built, deployed, or verified against the live domain.

No database schema, RLS, grants, seller-private data, payment configuration, or production deployment was changed as part of this implementation.


## 14. Server-rendered product metadata and public discovery — development-branch implementation

A serverless HTML metadata handler is now added for the existing public product paths:

- `/product/{uuid}` resolves only `catalog_product` records through the existing consent-safe `get_marketplace_public_share_card` RPC.
- `/offer/{uuid}` resolves only `farmer_offer` records through the same public projection.
- Vercel rewrites these paths to `api/public-product.ts`. The handler uses only the Supabase publishable/anonymous key (server environment names `SUPABASE_URL` and `SUPABASE_ANON_KEY`, with the existing `VITE_*` names as fallback); it must never use a service-role key.
- The handler validates UUIDs, relies on the public RPC's publication and seller-verification checks, escapes HTML metadata, limits images to HTTPS URLs, returns noindex for unavailable records, and emits product-specific title, description, canonical, Open Graph, Twitter and Schema.org Product data in the first HTML response.
- The handler then returns the current deployment's Vite HTML shell so normal browsers continue to boot the existing React application at the same public URL. The document language/direction is set to Persian for this first response.
- Server responses are cached briefly (five minutes) to balance crawler performance with publication changes. Lookup and shell fetch timeouts are bounded to fit a short serverless request.
- The dynamic sitemap lists only published `company_supplies` catalog products, matching the public share-card RPC's catalog-product scope and the existing anonymous read policy. The farmer-offer page itself remains publicly resolvable through the share-card RPC, but offers are not enumerated in the sitemap because the existing `marketplace_produce_offers_public` view grants SELECT only to authenticated users. No broader database grant or new listing RPC is introduced.

### Remaining verification gates

- Confirm the Vercel runtime has the Supabase URL and publishable/anonymous key available to Functions. No Vercel environment settings have been changed.
- Run the production build and verify TypeScript/Vercel Function compilation.
- Verify direct open and refresh for both `/product/{uuid}` and `/offer/{uuid}`, plus 404/noindex for unpublished or invalid IDs.
- Inspect the raw first HTML response (not only the rendered DOM) to confirm correct title, description, canonical, Open Graph image and JSON-LD.
- Verify `/sitemap.xml` contains only public product/offer URLs, then test representative URLs with Google Search Console URL Inspection and social link-preview debuggers.
- Confirm that an unauthenticated browser still loads the React product detail view after receiving the server-rendered HTML shell.

This implementation does not introduce a database migration, new database function, service-role access, private seller data, payment flow, or production deployment. The sitemap deliberately does not attempt anonymous reads from `marketplace_produce_offers_public`, whose existing grant is authenticated-only.
