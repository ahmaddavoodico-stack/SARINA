# SARINA Regional Phenology, Map Forecasts & Farmer Learning

**Status:** Approved architecture; engine forecast foundation implemented. Barhi evidence review is documented below, but no Khuzestan-specific thermal thresholds are approved yet. Farmer-conversation integration and map-stage rendering remain staged work.

## Product intent

SARINA should identify the mapped plant, understand its cultivar when known, locate the farm's agroclimatic region, and estimate the likely sequence from flowering through fruit development and harvest. A forecast may be slightly early or late; it is an operational estimate, not a claim that the plant has physically reached that stage.

Over time, conversations with farmers should improve the plant-level record and, with appropriate consent and review, contribute anonymized evidence to regional agricultural knowledge.

## Three separate truth layers

1. **Regional knowledge:** versioned, evidence-backed species/cultivar profiles, stage definitions, regional calendars, thermal-time thresholds, and climate normals.
2. **Farm forecast:** a dated estimate generated from the mapped species, cultivar, region, crop-cycle start, regional climate model, and available weather observations.
3. **Farm observation:** a farmer-reported or measured statement about a specific plant or planting, with timestamp, source, and confirmation state.

A forecast never overwrites an observation. A farmer observation never silently rewrites the regional knowledge profile.

## Forecast model contract

The first engine implementation is src/engine/planting/phenology.js (regional-gdd-v1). It accepts only a regional profile with status approved, a matching species, stage thresholds, a base temperature, a regional normal daily growing-degree-day rate, and evidence references. Actual daily temperatures are used where supplied; missing days fall back to the profile's regional normal and lower the confidence score.

The engine returns:
- estimated current stage and next stage;
- accumulated growing degree days;
- weather-data coverage and a confidence band;
- a date window for the next stage;
- region, evidence references, model version, and generation date;
- confirmed=false on every forecast.

There are intentionally no universal built-in flowering or harvest dates. If the regional profile is missing, unapproved, has a cultivar mismatch, or lacks evidence/thermal thresholds, the engine returns unavailable rather than inventing a calendar. Regional profiles should be added only after agricultural-source review and should distinguish cultivar and production system where those materially change timing. Temperature is the initial driver; humidity, rainfall, chilling, photoperiod, water stress, salinity, and other modifiers may be added only when a crop-specific model and evidence support them.


## Barhi in Khuzestan: evidence review (research-only; not an approved forecast profile)

The evidence currently supports the biological sequence and a few observed seasonal checkpoints, but it does **not** justify a numeric growing-degree-day threshold table for the Sabz Nasehi farm. Do not register an `approved` regional profile or generate dates from these observations alone.

| Evidence | What it supports | Limitation for SARINA |
|---|---|---|
| Rezazadeh et al., *Scientia Horticulturae* 160 (2013), Barhi in coastal Hormozgan, seasons 2009–2010 | The field protocol pollinated female spathes in early March; fruit maturity was followed from July into August. Pollen source significantly shifted maturity timing and the proportions of khalal/rutab/tamar. | Humid coastal Hormozgan is not inland Khuzestan; pollen source and year matter. These dates are study observations, not a calendar for Abadan/Khorramshahr. |
| Attaha & Al-Saadi (2015), Barhi in Abi El-Khasseb, Basrah, 2013 | Observed inflorescence appearance 12 March, spathe opening 27 March, pollination 29 March, kimri from 14 May, and early khalal 21 July. | One orchard, one season, across the border; useful as a nearby-region comparison only, not a Khuzestan calibration. |
| Iranian Journal of Horticultural Science, vol. 56(3), autumn 1404 (2025), mechanized pollen suspension for Barhi and Samaran in Khuzestan | Direct Khuzestan evidence confirms Barhi-specific pollination and fruit-set responses; traditional pollination outperformed the tested suspension treatments at the tested concentrations. | The accessible abstract does not provide phenology dates or GDD thresholds. It informs pollination context, not stage timing. |
| Barhi pollen-source and pollination-time study, hot arid southwest Iran (2013; Dashtestan, Bushehr) | Supports that pollination timing at natural spathe cracking and pollen source influence fruit set and maturity. | Dashtestan is not Khuzestan; cultivar and production-system details need matching before transfer. |

### Safe provisional checkpoints (not forecast dates)

- **Late winter to spring:** inspect male and female inflorescences and record actual spathe emergence/opening. Do not infer flowering from month alone.
- **At female spathe opening:** record the actual opening date and pollination date separately; pollen source/lot and pollination method are material metadata.
- **After pollination:** distinguish post-fertilisation/early fruit set from confirmed kimri; do not create visible bunches from the calendar.
- **Kimri → khalal → rutab → tamar:** keep stages separate. Barhi is often commercially valued at khalal, but a harvest event still requires farmer confirmation and observed maturity.
- **Harvest window:** use repeated field observations and fruit colour/firmness/quality checks; do not publish a fixed August/September window until local multi-year records support it.

### Data required before approval for Sabz Nasehi / Abadan area

1. At least three seasons of dated observations from Barhi palms in the target Khuzestan agroclimatic zone, preferably including the farm itself and nearby comparable orchards.
2. Per-tree or per-block dates for inflorescence emergence, female spathe opening, pollination, kimri onset, khalal onset, first and main harvest; record cultivar identity, palm age, pollen source, pollination method, irrigation/water stress, and abnormal fruit-set incidence.
3. Daily minimum/maximum temperature aligned to each observation year, plus humidity/rainfall where available. Validate a crop-specific thermal-time model against held-out seasons before choosing a base temperature or stage thresholds.
4. Agricultural specialist review and versioned approval. Until then, the engine must return `unavailable` for the real Khuzestan Barhi profile rather than borrowing Basrah/Hormozgan dates.


## Farmer conversation → observation → learning

When SARINA chats with a farmer, it may extract a structured candidate containing:
- farm and plant/planting identity;
- species and cultivar (if known);
- reported phenological stage;
- when the farmer observed it (not merely when the chat occurred);
- whether the statement is direct, approximate, uncertain, or inferred;
- source channel and a minimal evidence note.

If the plant identity, cultivar, stage, or observation date is ambiguous, SARINA asks one short clarification. A vague statement, hypothetical discussion, old anecdote, or assistant inference is not promoted to a current observation. A direct farmer statement can be stored as farmer-reported; it is marked confirmed for map-state purposes only after the farmer explicitly confirms the identified plant and stage, or after an authorized specialist/measured source verifies it.

Do not store raw conversation transcripts in the reusable knowledge base. Keep farm-specific observations under the farm's existing access controls. Knowledge reuse requires the existing consent, anonymization, access, and review controls.

## Learning loop

1. Compare forecast stage/window with the later farmer-reported or measured observation.
2. Store forecast error as a case outcome: early/late offset, species/cultivar, region, season, and available weather coverage.
3. Create an anonymized learning candidate; do not immediately alter a regional profile from one farm.
4. Aggregate independent cases, check data quality and outliers, and route candidate changes for agricultural specialist review.
5. Version and publish an updated regional profile only after review. Preserve the previous version and evidence trail.
6. Recompute forecasts for affected farms when the new profile is approved; do not rewrite their historical observations.

## Map presentation

- **Forecast:** show a subtle, visually distinct predicted-stage treatment and a date window. Never make it look like a confirmed crop.
- **Needs checking:** when the forecast window arrives, invite the farmer to inspect or answer a short SARINA question.
- **Farmer-confirmed:** show the actual stage and stage-appropriate plant visuals.
- **Harvested:** keep harvest history as a dated event; do not automatically restart the cycle.

Predicted flowers/fruits may be shown as a low-opacity preview only when the regional forecast is available. Confirmed flowers/fruits use the normal scene treatment. A calendar date alone must not create confirmed fruit, bunches, yield, or harvest records.

## Safety and farm-specific invariants

- The Sabz Nasehi date palms remain without visible fruit until a real flowering/fruit observation is recorded. A regional forecast may show a forecast-only marker or prompt, not falsely confirmed bunches.
- A stage transition must not change plant identity, coordinates, dimensions, planting count, or farm boundaries.
- Forecasts are not agronomic prescriptions and must not autonomously trigger irrigation, fertilizer, pesticide, pruning, harvesting, or other physical actions.
- A farmer can correct a prediction at any time. The correction takes precedence for that plant and is retained with provenance.
- Low confidence and missing data must be visible to SARINA; do not conceal them behind confident language.

## Implementation status

- [x] Add an evidence-gated regional growing-degree-day forecast utility.
- [x] Expose forecast generation through the farm engine and farm state store; persist it separately from farmer observations.
- [x] Include forecast data in plant-section cache invalidation and preserve it when rebuilding farm scene snapshots.
- [x] Expose forecast stage/window separately from confirmed growth stage in plant inspector data.
- [x] Add engine tests for forecast-only state and rejection of unapproved profiles.
- [ ] Connect approved regional profiles and live/archived weather sources.
- [ ] Connect structured farmer-conversation extraction, clarification, and confirmation to the farm record.
- [ ] Render predicted versus confirmed flowering/fruit visuals in the isometric scene.
- [ ] Add anonymized, consented case aggregation and specialist-reviewed regional profile updates.
- [ ] Validate Supabase persistence, reload behaviour, Android performance, and reduced-motion behaviour.


## Verification note

- GitHub Actions run 52173986147 executed the farm-scene and SARINA bridge test suite: 91 tests passed, including the two new regional-forecast tests.
- The same build then stopped at a TypeScript error in the existing scene-snapshot preservation assignment. The assignment has been changed to use an explicit scene-document record type and now preserves both farmer observations and forecasts.
- A build for that follow-up commit is still required; Vercel deployment checks remain blocked by the team's build-rate limit. No deployment is claimed.
