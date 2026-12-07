# Pilot 001 — Field Observation Protocol

**Pilot:** Sabz Nasehi date-palm orchard (repository record anonymized)  
**Trial layers:** Barhi date palm + banana + clover living cover  
**Status:** Protocol/template only; baseline has not yet been measured or verified  
**Data contract:** `knowledge/schemas/pilot-observation.schema.json`  
**Blank record template:** `knowledge/pilots/pilot-001-observation-template.json`

## 1. Purpose

Create the first structured, traceable field-learning record for SAI. The pilot will help SARINA compare crop health, production, water use, soil and management outcomes without confusing correlation with causation. It is not a pre-approved planting prescription.

## 2. Rules before collecting data

1. Obtain explicit consent for storing and using farm observations for research/learning. Keep exact address, owner identity, phone numbers and private documents out of the repository.
2. Start with a dated baseline. Do not change several management factors at once if a comparison is intended.
3. Give every plot, palm sample, banana plant group, soil sample and water sample a stable ID.
4. Every measurement must carry a date/time, unit, method, source and verification status.
5. Record farmer-reported values as reports, not as laboratory or instrument measurements.
6. Leave unknown values null/empty. Never estimate an irrigation volume, yield, spacing, fertilizer rate or diagnosis to make the form look complete.
7. Record failed, neutral and adverse outcomes as carefully as positive outcomes.
8. Do not apply a new treatment or change irrigation solely to satisfy the protocol; operational decisions remain with the farmer and qualified specialist.

## 3. Establish the comparison units

- Map the orchard boundary, palm rows, irrigation direction, drains, banana positions and clover-covered areas.
- Divide the orchard into stable plot/strip IDs based on real layout and management differences. Record plot area and mapping method.
- If a comparable area without an intercrop already exists, record it as an observational comparison. Do not label it a control unless management and baseline comparability are documented.
- Record palm IDs or representative tagged samples; do not assume all palms are equivalent.
- Keep date palm, banana and clover inventories and outcomes separate.

## 4. Baseline checklist

### A. Farm and plot

- Authorized farm-profile region/agroecological zone; plot area; slope; shade/canopy; planting geometry; palm count and age evidence.
- Confirm date-palm cultivar and banana cultivar; identify clover to species where possible and retain seed-lot label.
- Record planting dates, survival counts and any missing plants.

### B. Soil and drainage

- Use representative, labeled soil samples with plot ID, depth, sampling date, sampling pattern and laboratory/method.
- Where available, capture texture, pH, EC, organic matter, carbonate/lime, major nutrients and relevant micronutrients. Do not infer values from appearance.
- Inspect drains and record water standing/saturation duration, water-table observations if safely measurable, infiltration/percolation method and recent drain maintenance.
- Heavy clay or calcareous soil remains a reported description until verified by suitable testing.

### C. Water and irrigation

- Record source, delivery system, event start/end, duration, area served and measured volume. If volume is estimated, mark the method and uncertainty.
- Test irrigation water through a suitable laboratory: at minimum EC plus locally relevant indicators such as SAR, chloride, boron and TDS.
- Record rainfall separately from irrigation. Do not convert irrigation duration into volume without a measured or calibrated flow rate.

### D. Plant health and production

- For palms: living/dead count, canopy/leaf condition using a consistent scale, new-leaf growth, flowering, bunch count, bunch weight, harvest date/stage, fruit quality and losses.
- For banana: plant/sucker count, survival, growth/phenology, bunch count/weight, harvest stage and marketable yield.
- For clover: species confirmation, ground-cover percentage, biomass using a repeatable quadrat method, mowing/incorporation/return-to-soil dates and observed competition.
- Record pests, disease-like symptoms and interventions with photos only where consented and safely attributable; symptoms are not a confirmed diagnosis.

## 5. Repeated observation schedule

Use the same tagged sample units and methods each time. Frequency should be practical and agreed with the specialist; record actual dates rather than assuming a schedule was followed.

| Domain | Minimum repeated record |
|---|---|
| Irrigation | Every event: date, duration, measured/estimated volume, plot served, source |
| Drainage | After irrigation/rain: standing water, duration, drain condition |
| Date palm | Monthly health/growth snapshot; flowering, bunch and harvest events |
| Banana | Monthly survival/growth snapshot; flowering and harvest events |
| Clover | Establishment, coverage and biomass before each management event |
| Soil/water | At baseline and when a specialist-defined reason warrants repeat sampling |
| Inputs/labor | Every application or operation: product/material, amount actually used, unit, area, date, operator; preserve label/source |
| Weather | Daily/source-linked rainfall and temperature if reliable local data are available |

## 6. Productivity and resource metrics

Calculate only when the underlying numerator, denominator, sample and period are present:

- Date palm: bunches per sampled palm; kg harvested per palm; marketable kg per palm; mean bunch weight; fruit quality share; harvest loss.
- Banana: harvested bunches and marketable kg by plot/plant group.
- Clover: cover percentage and dry-matter biomass per sampled area, with method and moisture basis.
- Land productivity: crop-specific marketable yield per measured plot area and period. Do not add unlike crop yields into one number without an explicit valuation method.
- Water productivity: crop-specific marketable yield per measured irrigation water (and state whether rainfall is excluded). Do not calculate if water volume is estimated without a defensible calibration.
- Costs: measured inputs and labor by crop/plot where possible.

Always report sample size and uncertainty. A single season or one orchard is a local case, not a regional benchmark.

## 7. Comparison and interpretation

- Prefer matched strips/plots or staged changes where feasible; document why plots are comparable and all differences.
- Track confounders: palm age/cultivar, shade, soil variation, irrigation distribution, drainage, salinity, weather, pest pressure, input and labor differences.
- Separate raw observations, derived calculations, specialist interpretation and model hypotheses.
- Do not claim that banana or clover caused a yield change unless the design and evidence support that inference.
- Clover nitrogen contribution requires species identification, effective nodulation/compatible rhizobia and biomass management; do not assume an automatic fertilizer credit.
- Banana's water demand and root-zone competition must be assessed against actual water availability and drainage; do not presume compatibility.

## 8. Stop and escalate

Pause any experimental expansion and request qualified review if there is worsening palm decline, new mortality, prolonged root-zone saturation, suspected salinity/toxicity, unusual disease/pest spread, unsafe water, or a proposed chemical intervention. The protocol does not authorize chemical use or prescribe doses.

## 9. SAI learning and publication gate

1. Validate record schema, units, provenance, sample basis and missingness.
2. Preserve original observations; derived values must link to source observation IDs and calculation method.
3. Anonymize and remove identifying metadata before repository use.
4. Specialist reviews agronomic interpretation and limitations.
5. Conflicting, inconclusive and adverse cases remain visible in the internal evidence trail.
6. Only after review may a case become a candidate knowledge record. Publication requires the existing SAI approval workflow; a repository commit or successful pilot alone never publishes knowledge.

## 10. First practical data collection session

Start with the low-burden inventory: confirm palm and banana counts by plot, identify the clover as far as possible from its seed label or a clear sample, sketch the irrigation/drain layout, and note the date of the last irrigation. Then arrange representative soil and irrigation-water testing before interpreting the reported decline or expanding intercrops.
