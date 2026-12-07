# SARINA Agricultural Knowledge Base V1

**Status:** Initial database foundation implemented; date-palm taxonomy and tree-level productivity metrics seeded. No disease, pest, treatment, or yield benchmark facts are published yet.  
**Owner:** SAI knowledge governance; SCI remains the router and execution authority.

## 1. Purpose

Build a structured, growing agricultural knowledge repository that can cover crop pests, diseases, nutrient disorders, soil and water constraints, environmental stress, crop management, reproductive stages, and productivity. Date palm is the first fully scoped crop family; the model remains crop-neutral.

This repository complements, rather than replaces:
- `sarina-dictionary.ts`: deterministic multilingual vocabulary and routing synonyms;
- `sarina_faq_*`: reusable, reviewed short answers;
- `farm_productivity_*`: farm measurements, baselines, benchmarks, plans, and outcomes;
- `farm_productivity_knowledge_candidates`: consent-governed, anonymized case-derived learning candidates;
- SCI: intent routing, risk gates, task lifecycle, and specialist handoff.

## 2. Knowledge record structure

Each stable knowledge identity has:
- entry type: pest, disease, nutrient deficiency/toxicity, abiotic or physiological disorder, management practice, productivity reference, or symptom;
- crop, variety, and region applicability;
- risk level and required answer mode;
- localized, versioned content;
- common/local names and synonyms;
- symptom profile, differential diagnoses, causal factors, and favorable conditions;
- diagnostic protocol and prevention/management options;
- explicit safety/regulatory notes and expected yield impact;
- evidence references and review history.

A new edit creates a new version. Previous versions and review events remain auditable. AI-generated text and unverified field reports remain drafts/candidates; they cannot be retrieved as authoritative published knowledge.

## 3. Evidence and publication policy

- Published entries require at least one current, traceable source.
- High/critical-risk material requires qualified-specialist approval and `must_escalate` routing.
- Chemical control content must be grounded in current, locally applicable registered product labels and official regulations. No generic pesticide dose or product recommendation is inferred from a disease name.
- Diagnosis must distinguish confirmed diagnosis, probable differential, and unconfirmed symptom.
- Missing information remains missing; a farmer report is not a laboratory result.
- Evidence grade, confidence, source date, access date, applicability limits, and review status remain visible.
- A single successful case is not proof of causation or universal efficacy.

## 4. Date-palm knowledge taxonomy

Seeded categories:
1. Pests
2. Diseases
3. Nutrient disorders
4. Soil, water, salinity, and drainage
5. Abiotic/environmental stress
6. Flowering, pollination, fruit set, and fruit development
7. Orchard management and cultivation
8. Yield and productivity

These are topic shelves, not published diagnoses. An initial six-record Persian draft pack has been added: red palm weevil, white scale, Bayoud disease, black scorch, Graphiola leaf spot, and Khamedj inflorescence rot. The records include symptom patterns, differential diagnoses, safe inspection steps, applicability limits, and eight source references (FAO technical material, the FAO 2020 red palm weevil guide, and UF/IFAS for Graphiola). All six remain draft and are not returned by the retrieval RPC until qualified review and publication. No chemical treatment or dose has been populated.

## 5. Productivity and yield model

Reuse the existing farm productivity measurements and benchmark tables. Added crop-aware metrics:
- yield per tree (kg/tree/season);
- marketable yield per tree;
- bunches per tree per season;
- average bunch weight;
- Grade A fruit share;
- harvest loss rate;
- water productivity (kg marketable yield per m³ applied).

Per-tree and per-bunch measurements require an explicit measurement basis and sample size; aggregated samples of trees or bunches also require a recorded sampling method. These database constraints have been validated against existing measurements. Benchmark rows can record crop-age range, planting-density range, measurement basis, management intensity, harvest stage, and methodology.

A reference must not be called an optimum solely because it is the highest reported value. Comparisons must match, or explicitly qualify, crop and variety, tree age, region, season, density, irrigation, soil, management, harvest stage, quality grade, measurement method, and sample size.

### Initial Barhi draft references

Eleven context-specific draft observations have been loaded into `farm_productivity_benchmarks`, all with `status='draft'` and hidden from authenticated farmer reads until verified and published:
- 10-year-old tissue-culture Barhi at Al-Dawwar, Iraq: 47.10 kg/tree (2022) and 61.80 kg/tree (2023), under the reported 40 kg/tree sheep-manure treatment; 54 palms were used across the factorial experiment, but per-treatment sample size is not stated.
- Humid coastal southern Iran: 58.4 kg/tree marketable yield for a reported pollen-source treatment, with 24.7% culled fruit (2009–2010).
- Khuzestan/Ahwaz research-station report: 54.08 kg/tree for Barhee during the 1998–2003 cultivar trial; tree age and sample size are not stated.
- Historical FAO varietal description: average 200 kg/palm and an upper value of 500 kg/palm in Israel; period, age, sample size, and management are unspecified, so this is a low-quality historical context only.
- Southern Iraq preprint: annual mean yields of 89.674 and 97.6 kg/tree and water-productivity values of 0.57 and 0.63 kg/m³ for 2023 and 2024; peer-review status and full methods still require verification.
- Newly established Barhee orchard at King Abdulaziz University: treatment yields of 12.4 and 16.5 kg/tree under 70% and 115% water regimes; age and sample size are not stated.

These observations are intentionally not combined into one recommended yield. The differences are evidence that variety, tree age, orchard establishment, pollination, water regime, harvest stage, and management must be matched before a comparison is made. The first pilot's approximately 15-year-old Barhi palms cannot yet be assigned a single expected-yield target from these sources.


For each orchard/field, SARINA should distinguish:
1. observed farm performance;
2. comparable regional reference range;
3. attainable target under stated conditions;
4. measured change after an improvement plan.

Do not populate benchmark values until a credible source, license, period, sample size, statistic, and comparability metadata are available. No universal fixed yield-per-tree target is seeded.

## 6. Retrieval and SCI integration

The `search_sarina_agri_knowledge` RPC is read-only, RLS-respecting, and returns only active, published, in-date versions. Full-text retrieval indexes local names, synonyms, symptoms, differential diagnoses, causal factors, diagnostic steps, management notes, safety notes, and yield-impact context. It requires known crop scope for crop-specific entries and filters variety/region when supplied. The Edge Function adapter validates returned identifiers, risk mode, evidence grade, confidence, content shape, and evidence references. Matched approved content is passed to the farm-scoped SARINA chat model and attached to specialist task payloads, with source references and safety limits.

Retrieval is evidence discovery, not an autonomous diagnosis or physical action. SCI and the existing specialist review gates remain authoritative. Low-confidence, high-risk, or poorly matched results must escalate.

## 7. Privacy and access

- Knowledge tables contain reusable, curated knowledge—not raw private conversation text or identifiable farm records.
- Draft curation and review tables are service-role only.
- Authenticated users can read active topics, active entry identities, published current versions, and their evidence references.
- Anonymous access is revoked; RLS is enabled on every new public-schema table.
- Private farm case learning continues through its existing consent and anonymization workflow.

## 8. Delivery sequence

1. **Foundation:** schema, review gates, RLS, search RPC, date-palm taxonomy, tree-level productivity metrics. (Implemented in migration `20261130090000`.)
2. **First content pack:** review and improve the twenty-one initial date-palm drafts, then add sourced nutrient disorders, additional pests/diseases, and look-alike symptoms; all remain draft until approval.
3. **Performance reference pack:** gather official/university/regional data for date-palm yield by variety, tree age, region, density, irrigation, and harvest quality. Do not manufacture target numbers.
4. **Knowledge curation workflow:** admin/specialist draft, source attachment, review, publication, expiry, and revision.
5. **Farmer-facing integration:** use approved knowledge in farm-specific answers, with clear evidence, uncertainty, and specialist handoff.
6. **Outcome learning:** use consented and anonymized farm cases to propose new candidates; require evidence and review before promotion.

## 9. Acceptance criteria

- No draft or unreviewed record is returned by retrieval.
- High/critical knowledge cannot be published without specialist approval and escalation mode.
- Every published version has current evidence and an audit event.
- Crop/variety/region mismatch does not return scoped knowledge.
- Tree-level yield records carry sample size and measurement basis.
- Benchmarks expose their units, period, source, license, sample size, and comparability metadata.
- No fixed date-palm optimum is asserted without an evidence-backed, context-matched reference.
