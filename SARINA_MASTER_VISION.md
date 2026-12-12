# SARINA — Master Vision
**Document role:** Canonical product vision and owner-approved principles  
**Status:** Active reference  
**Last consolidated:** 2026-12-08  
**Repository:** `ahmaddavoodico-stack/SARINA`

## 1. Purpose

SARINA is a farmer-first agricultural platform and professional ecosystem built around **human + software + company**. Its promise is:

> **No farmer is alone.**  
> **هیچ کشاورزی تنها نیست.**

The product's guiding theme is **THE HUMAN FIRST — انسان، پیش از فناوری**.

SARINA is not merely a farm-management dashboard, an online shop, a social network, or an AI chatbot. It coordinates people, agricultural knowledge, software, services, and responsible execution around real farm outcomes.

## 2. Product principles

1. **Human first:** technology serves farmers and agricultural professionals; it must not make them serve the software.
2. **Complexity at the core, simplicity for the user:** the platform may be sophisticated internally, but everyday interactions must remain understandable and low-effort.
3. **Decision accuracy:** distinguish verified facts, user statements, estimates, AI inferences, and unknown information. Never present an estimate as a measurement.
4. **Execution responsibility:** recommendations should connect to a responsible person, next action, status, and evidence when execution is required.
5. **The 80% rule:** prefer a dependable, useful solution that can be tested over a theoretically perfect system that delays real-world learning.
6. **Companion, not police:** SARINA coordinates and supports; it is not a surveillance or enforcement system.
7. **Few menus, many capabilities:** keep navigation calm and short. Do not remove underlying functions merely to simplify the interface.
8. **No duplicate sources of truth:** reuse canonical users, farms, crops, products, organizations, conversations, and permissions.
9. **Consent and dignity:** farmers control what personal, farm, and commercial information is disclosed.
10. **Low-cost learning:** during the pilot, prefer free or limited-cost services where practical. Do not introduce paid dependencies without a clear benefit and owner approval.

## 3. Who SARINA serves

- **Farmers and producers:** manage farm information, understand productivity, receive support, coordinate work, and present approved products or harvests.
- **Agricultural specialists:** review authorized cases, provide evidence-based recommendations, collaborate with farmers, and build professional credibility.
- **Buyers:** discover verified producers and offers, communicate requirements, and negotiate with appropriate disclosure.
- **Suppliers and companies:** publish approved products/services and serve eligible customers.
- **Service providers and institutions:** provide clearly scoped testing, certification, logistics, institutional services, and support.
- **SARINA operations:** govern identity, trust, permissions, quality, coordination, and platform integrity.

## 4. Approved product identity: Agricultural Business & Professional Ecosystem

SARINA's commercial and professional direction is an integrated ecosystem, not a standalone shop.

Its connected capabilities include:
- professional agricultural marketplace and supplier catalogs;
- individual farmer/producer storefronts connected to approved farm and harvest evidence;
- professional profiles for farmers, specialists, buyers, companies, and suppliers;
- two-way following and a purposeful professional activity feed;
- a knowledge-centered professional network for documented field experience, education, questions, research, and collaboration;
- buyer–seller discovery, inquiries, negotiation, orders, and later governed contracts;
- one centralized SARINA conversation experience with contextual threads for products, buyers/sellers, farm cases, specialists, collaboration, and general professional communication.

The network must not become an engagement-driven copy of a general social network. Prioritize useful knowledge, credible activity, professional identity, and real agricultural relationships over vanity metrics and endless scrolling.

## 5. Farmer experience
- **Value before data collection and trust through familiar evidence:** after the farmer consents to register a farm and its boundary is saved, SARINA should immediately return a useful, evidence-grounded first insight about the land (soil, terrain, water or climate), invite one simple farmer-observation check, and explain what the answer changes. Only then should it naturally bridge to less familiar market and commercial opportunities. Never create unnecessary forms, repeated questions, or daily reporting burdens. Clearly distinguish measured facts, sourced estimates, farmer observations and unknowns; never infer exact soil measurements from coordinates alone.

- Keep onboarding conversational and low-friction; ask only for missing or materially uncertain information.
- Apply the principle **one answer, multiple useful data points**: extract all relevant facts from a farmer's answer, confirm what was saved, and ask only the most important remaining question.
- Do not repeatedly ask for farm name, area, or facts already recorded.
- Prefer voice when useful, with chat as a fallback.
- Show a clear farm scene and practical daily/weekly actions rather than exposing raw technical forms.
- Do not make farmers operate complex mapping or data-entry tools when SARINA can derive a useful draft and ask for confirmation.
- Show uncertainty and provenance in plain language.
- Keep the farmer in control of commercial publication, data sharing, recommendations acceptance, and commitments.

## 6. Farm intelligence and shared spatial workspace

The farm record is the canonical source for farm identity and agricultural facts. The map is a useful representation of that record, not a separate source of truth.

The approved direction is a reusable internal **SARINA Farm Scene Engine**:
- scene construction belongs to SARINA's deterministic software engine, not a generative AI call on every map load;
- imagery or AI may help extract and interpret source information, but the engine owns scene construction and rendering;
- scene features must preserve stable SARINA IDs, WGS84 source geometry, provenance, confidence, and confirmation state;
- estimates and proposed interventions must never look like confirmed physical assets;
- an authorized specialist may place a location-specific observation or proposed action; the farmer should see the same saved item at the same farm location;
- access is limited to the farmer and specialists authorized for that farm/case under existing permissions.

The v2 engine archive remains subject to source-package receipt, integrity verification, and integration audit before production adoption. Do not replace the current renderer or alter production data merely because a package is described as ready.

## 7. AI and human responsibility

SARINA's central assistant coordinates the farmer experience and uses the existing SARINA intelligence architecture. Specialized agents may perform bounded tasks such as market research or catalog preparation, but:
- they do not become independent sources of truth;
- they cannot bypass SARINA authorization, consent, or audit controls;
- they do not make binding agricultural, legal, or commercial commitments;
- their outputs must be labeled as recommendations or drafts until validated by the responsible person.

Voice persona and multilingual behavior must follow the existing product decisions and language implementation, not be replaced casually by a new provider.

## 8. Success measure

SARINA succeeds when farmers can make better-informed decisions, access credible expertise and markets, coordinate real work, and retain control over their information—with less friction and without being left alone.

Every proposed feature should answer: **Which real farmer or professional need does this solve, what evidence supports it, who is responsible, and how will we know it works?**

## 9. Authority and change control

This document records the product owner's consolidated direction. If implementation documents or legacy notes conflict with these owner-approved principles, do not silently choose one. Identify the conflict and request clarification before a consequential product or architecture change.

This document does not authorize code changes, schema migrations, production-data changes, external communications, paid services, or deployments by itself.
