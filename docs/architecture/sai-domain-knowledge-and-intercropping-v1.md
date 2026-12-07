# SAI Domain Knowledge and Intercropping Architecture — V1

**Status:** Architecture baseline; implementation is incremental and gated  
**Owner:** SAI knowledge governance  
**Runtime authority:** SCI remains the single task router and execution authority  
**Canonical strategy:** Extends `docs/architecture/sarina-agricultural-intelligence.md` and `docs/architecture/sarina-agricultural-knowledge-base-v1.md`; it does not create a second intelligence orchestrator.

## 1. Purpose

Define a shared, evidence-governed agricultural knowledge foundation that can support every SARINA agricultural capability: water, soil, weather, crop health, cultivation, digital farm maps, specialist workflows, farmer guidance, productivity, and market-quality records.

The repository is the human-reviewable canonical source for curated knowledge definitions and source metadata. Supabase is the searchable runtime store. SAI retrieves and contextualizes knowledge; SCI routes tasks, enforces policy, and coordinates specialists/providers. Neither a model response nor a single field observation can publish authoritative knowledge.

## 2. Architectural invariants

1. **One knowledge contract:** all agricultural modules use the same crop, variety, region, evidence, provenance, confidence, risk, and review vocabulary.
2. **One router:** SAI is not a second orchestrator. SCI remains responsible for routing, task state, handoff, permissions, and execution.
3. **Repository + runtime index:** version-controlled files are the reviewable source; Supabase is the queryable runtime projection. Runtime rows must retain source file, content version, and import provenance.
4. **Evidence before recommendation:** distinguish sourced facts, expert-reviewed interpretation, farmer-reported observations, measured data, model-generated hypotheses, and unknowns.
5. **Context-bounded applicability:** crop, cultivar, phenological stage, region, soil, water, climate, orchard layout, management, season, and measurement method must be considered when relevant.
6. **No silent inference:** missing values stay missing. Never infer a laboratory result, diagnosis, application dose, yield target, or farm measurement.
7. **Human authority:** high/critical-risk and consequential recommendations require qualified review and applicable farmer confirmation. No autonomous pesticide application, fertilizer dosing, irrigation actuation, purchasing, or other physical action.
8. **Privacy by design:** reusable knowledge is separated from identifiable farm records. Case-derived learning requires the existing consent, anonymization, access, and review controls.
9. **Provider neutrality:** the knowledge contract must remain usable without any particular external AI provider.
10. **Fail safely:** if evidence, context, permissions, or a safe route is insufficient, explain the gap and request data or escalate.

## 3. Knowledge domains

| Domain | Canonical content | Main consumers |
|---|---|---|
| Plant and crop profiles | taxonomy, names, cultivars, growth stages, climate/soil/water needs, spacing, propagation, care, harvest | crop planning, farm map, specialist and farmer assistants |
| Pests and diseases | symptoms, causal agents, differentials, diagnostic protocols, prevention, locally lawful management | crop-health intelligence, specialist cases |
| Soil, water and climate | soil constraints, water quality, irrigation suitability, weather thresholds, drainage and environmental interactions | soil, water, weather and farm assessment agents |
| Intercropping and agroecology | companion relationships, spatial/temporal designs, competition, benefits, risks, evidence | digital farm map, crop planning, specialist proposals |
| Productivity and quality | per-tree/per-area yield, marketable share, bunch/fruit metrics, losses, water productivity, sampling basis | productivity intelligence, specialist plans, marketplace quality |
| Regional knowledge | agroecological zones, locally relevant crop calendars, pest pressure, water/soil context, local regulations | regional assessment and recommendations |
| Cases and outcomes | consented, anonymized observations, interventions, follow-ups, measured outcomes and expert review | SAI learning candidates and evidence review |

These are logical shelves in one knowledge system, not separate autonomous agents or duplicated databases.

## 4. Canonical plant profile

Every plant profile should use the versioned contract in `knowledge/schemas/plant-profile.schema.json`. Minimum conceptual fields:

- stable identity, scientific name, Persian/Arabic/English/local names, synonyms and taxonomic status;
- crop/use categories and cultivar/variety distinctions;
- regional suitability with explicit geography and agroecological context;
- temperature, heat/cold tolerance, light, humidity and phenological requirements;
- soil texture, pH, salinity, drainage and rooting context;
- irrigation quantity/frequency only where supported, water quality sensitivity and growth-stage differences;
- spacing, density, root depth/spread, canopy size, planting/propagation and seasonal window;
- nutrition, pruning, maintenance, harvest, yield and quality metrics with measurement basis;
- pests, diseases, shared hazards, contraindications and safety notes;
- evidence, confidence, review state, reviewer, source version, validity and re-review triggers.

Values may be numeric ranges, categorical descriptions, or unknown. Units and method are mandatory for quantitative claims. No universal numeric prescription is allowed where local context is material.

## 5. Intercropping compatibility engine

Use `knowledge/schemas/intercropping-relation.schema.json` for each directed, context-bounded relationship between a primary crop and a companion plant.

### 5.1 Evaluate before ranking

The engine must first apply hard constraints and exclusions, then assess:

1. regional and seasonal suitability;
2. water quantity and quality compatibility;
3. drainage and soil compatibility;
4. light and canopy/shade effects;
5. rooting depth, root-zone overlap and competition;
6. nutrient demand and nutrient cycling;
7. shared pests/diseases and host relationships;
8. allelopathy or other known negative interactions;
9. operational access, machinery and harvest interference;
10. expected production, biodiversity, soil-cover, erosion, pollination or economic objectives;
11. evidence quality and local validation status.

A high score cannot override a contraindication, missing critical context, or low-confidence/high-risk evidence. If key farm data is missing, return a conditional shortlist or request the missing data rather than a definitive ranking.

### 5.2 Relationship outcomes

Allowed compatibility states:
- `supported`: credible evidence supports the stated objective in the specified context;
- `conditionally_supported`: potential benefit depends on explicit conditions and management;
- `neutral_or_unproven`: insufficient evidence of a meaningful positive or negative effect;
- `competitive_or_risky`: documented competition or risk under the stated context;
- `not_recommended`: credible contraindication or unacceptable risk;
- `unknown`: not yet evaluated.

Do not translate these states into universal labels such as “good companion” without the region, objective, and conditions.

### 5.3 Example hypotheses requiring contextual validation

- Date palm + banana: evaluate water demand, drainage, light, root-zone competition, spacing, cultivar and market objective. It is not automatically suitable for heavy, poorly drained or water-limited sites.
- Date palm + clover: evaluate clover species, rhizobial compatibility and nodulation, biomass return, mowing/termination, seasonal water competition and soil salinity. Nitrogen fixation does not mean all fixed nitrogen becomes immediately available to the palm.
- Orchard + rosemary or mint: treat pest-repellent or pest-control claims as hypotheses unless supported by specific pest, crop, region and field evidence. Account for water demand, spread, harvest and competition.

These examples are research questions, not approved universal recommendations.

## 6. Recommendation products

### Specialist proposal

The specialist assistant composes a structured, source-attributed proposal containing:
- farm and plot context, data provenance and missing critical inputs;
- observations separated from confirmed diagnoses;
- differential diagnoses and discriminating tests;
- water, soil, climate and crop-stage interpretation;
- crop and intercropping options with compatibility conditions and alternatives;
- spatial/temporal layout guidance where map data is adequate;
- action plan, timing, monitoring indicators and stop/escalation conditions;
- productivity and quality baseline with comparable references only;
- cost/resource implications when supported;
- evidence citations, confidence, risks, assumptions and unresolved questions.

It is a draft for qualified specialist review, not an automatic instruction.

### Farmer guidance

The farmer assistant transforms the same approved evidence into plain, short, stepwise language:
- what is known and what is not yet known;
- what to observe or measure next;
- safe, reversible steps where appropriate;
- what not to do until diagnosis/review;
- when and how to contact a specialist;
- a simple follow-up question or report request.

It must not hide uncertainty or exceed the authority of the approved recommendation.

## 7. Evidence and learning lifecycle

`capture → normalize → contextualize → retrieve → propose → validate → publish → apply → observe → re-evaluate`

Each candidate retains:
- provenance type: primary research, official guidance, extension publication, laboratory result, expert assessment, farmer report, sensor/imported dataset, or model hypothesis;
- citation/source URL, publisher, publication date, access date and license/usage constraints;
- applicability scope and known limitations;
- evidence grade and confidence as separate fields;
- reviewer, review decision, timestamp, version and expiry/review trigger.

Field outcomes must include adoption, deviations, intervention details, follow-up interval, measurement method and adverse/neutral outcomes where available. Correlation is not causation. A single successful case is not proof of efficacy.

## 8. Productivity comparability

Never compare or present yield as a universal target without matching or qualifying:
- species and cultivar;
- age and establishment method;
- region, season and climate;
- density and orchard layout;
- irrigation source, water quality and regime;
- soil and drainage;
- management intensity and pollination;
- harvest maturity/stage and market grade;
- sample size, sampling method, statistic and measurement basis.

Keep separate: observed farm performance, comparable reference range, attainable target under explicit assumptions, and measured change after an intervention. Water productivity must state the water boundary (applied, delivered, or consumed) and calculation method.

## 9. Integration contracts

| Existing capability | Required SAI contract |
|---|---|
| Water intelligence | crop/stage water demand, water quality sensitivity, irrigation method, soil infiltration/drainage and uncertainty |
| Soil intelligence | crop/root requirements, soil constraints, salinity, nutrient availability and diagnostic limits |
| Weather intelligence | local forecast/history, phenology, heat/cold/frost/wind thresholds and source timestamps |
| Digital farm map | plot geometry, crop locations, age/variety, spacing, irrigation assets and spatial confidence |
| Crop-health intelligence | crop-scoped knowledge retrieval, symptoms, differentials, diagnostic protocol, risk and source references |
| Specialist workspace | evidence-backed draft proposal, missing-data list, approval/rejection and rationale |
| Farmer workspace | localized, role-appropriate, safe guidance and follow-up capture |
| Productivity intelligence | measured indicators, comparable benchmarks, baseline, plan and outcomes |
| Marketplace | traceable production/quality facts and permitted certifications; no inferred claims |

Every integration must use authorized farm/plot scope and preserve provenance. Do not create duplicate crop dictionaries, independent diagnosis engines, or separate task routers.

## 10. First validation pilot

Use an anonymized pilot record under `knowledge/pilots/`. The initial trial context is date palm (primarily Barhi, reported orchard age around 15 years), with banana as an intercrop and clover as ground cover, using furrow/ridge irrigation. Soil and drainage concerns have been reported but require measurements. Irrigation volumes/frequency, water salinity, exact spacing, species/cultivar details for intercrops, baseline yield, soil/lab tests and treatment history are not yet fully verified.

The pilot must distinguish:
- farmer-reported baseline;
- measured baseline;
- proposed trial design;
- intervention actually performed;
- follow-up observations and measured outcomes;
- specialist-reviewed interpretation.

Where feasible, use comparable strips/plots or staged trials rather than changing the whole orchard at once. Record adverse and neutral outcomes. Do not publish identifiable farm details or promote the pilot observations as general agronomic facts.

## 11. Delivery and acceptance gates

1. Architecture and contracts reviewed; no duplicate orchestrator or competing schema.
2. Canonical plant and relation schemas validated with example fixtures.
3. Repository-to-Supabase import mapping documented; no production migration until schema gap analysis, migration review, RLS review and backup plan are complete.
4. Regional plant catalog seeded only with sourced, scoped records; drafts remain unavailable to farmer retrieval.
5. Compatibility retrieval returns context, exclusions, evidence and uncertainty, not a naked score.
6. Specialist and farmer output profiles use the same approved knowledge with distinct authority and language.
7. Pilot capture and review workflow tested with anonymized fixtures.
8. Existing crop-health and productivity knowledge retrieval remains backward-compatible.
9. Automated tests cover privacy, publication gates, region/cultivar filtering, contraindications, missing context and evidence provenance.

## 12. Out of scope for this architecture increment

- Publishing draft agronomic facts;
- automatically generating pesticide/fertilizer doses;
- autonomous farm actuation or purchasing;
- changing production database schema or policies without a separately reviewed migration;
- asserting pilot causality or universal suitability;
- replacing SCI, existing productivity tables, the farm case system, or the specialist approval workflow.
