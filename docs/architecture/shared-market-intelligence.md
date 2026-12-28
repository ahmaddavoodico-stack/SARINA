# SARINA Shared Market Intelligence

## Purpose

Manus is a research execution adapter, not the farmer-facing knowledge system. A useful, reviewed research result should become reusable SARINA knowledge so similar questions do not create repeated Manus missions or consume additional mission quota.

## Data boundary

- `sarina_manus_market_research_drafts` remains the private, unreviewed report inbox.
- `sarina_market_intelligence_versions` stores only reviewed crop-level market facts, sources, recommendations, destination scope, confidence, review metadata and a validity date.
- Shared knowledge intentionally has no farmer ID, farm ID, private chat transcript, offer quantity, seller contact or private offer fields.
- `sarina_agri_knowledge_*` remains the separate curated agronomic knowledge base. Market opportunities and agricultural diagnosis are not mixed into one taxonomy.

## Lifecycle

1. Manus submits one private report. Submission is not publication.
2. A SARINA administrator checks the source quality, product/variety match, market scope, dates, regulatory caveats and farmer-independent wording.
3. The administrator publishes a reviewed version using `admin_publish_sarina_market_research_knowledge`. The RPC requires at least three HTTPS sources, at least one finding, an explicit review note, and a validity date no more than 365 days ahead. The default validity is 90 days.
4. Publishing supersedes the prior published version for the same product, variety and market scope. Historical versions remain available for audit.
5. Before creating a new Manus task, SARINA checks for a current published version matching the product, variety and requested destination markets.
6. On a match, SARINA creates a private delivery copy for that farmer's conversation and marks the request as report-received. It does not create a Manus task.
7. If no suitable current knowledge exists, SARINA continues through the existing idempotent Manus request path.

A destination-specific report is not reused for an unrelated destination. A version with an empty destination list is treated as a general/global crop overview. Expired and withdrawn versions are never used.

## Administrator publication RPC

Only authenticated SARINA administrators can execute this function; the function itself verifies `is_sarina_admin()`.

```sql
select public.admin_publish_sarina_market_research_knowledge(
  p_draft_id := '<private-report-draft-uuid>',
  p_product_name := 'خرما',
  p_variety := 'برحی',
  p_destination_markets := array['United Arab Emirates','India'],
  p_valid_until := current_date + 90,
  p_confidence := 0.78,
  p_review_note := 'Sources, product match, destination scope and date-sensitive claims reviewed.'
);
```

Use exact destination names that match the market names in farmer requests. Leave `p_destination_markets` empty only for a genuinely general/global report. Do not publish a report containing farmer-specific or private commercial information.

## Domain routing

The shared knowledge experience is one SARINA capability, but its source records remain domain-specific:

- Market/export opportunity research → `sarina_market_intelligence_versions`.
- Agronomic facts, diagnosis and crop-management guidance → the existing versioned `sarina_agri_knowledge_*` foundation.
- A farmer's own farm dossier, private case, offer, quantity or catalog → remains private to that farmer or seller; it is not copied into shared knowledge.
- Other Manus mission domains should add a reviewed domain adapter and retrieval path rather than dumping unrelated reports into one untyped table.

This keeps one farmer-facing SARINA intelligence layer while preserving the correct evidence model, freshness rules and privacy boundary for each domain.

## Operational rule

Knowledge lookup failure is fail-closed: SARINA does not silently launch another potentially duplicate mission when it cannot verify the shared knowledge store. It records an unavailable state for follow-up instead.
