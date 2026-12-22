/**
 * Species registry. Each species maps to one procedural plant *model*
 * ('palm' | 'banana' | 'canopy' | 'crop'). Adding a crop means adding an entry
 * here (or calling registerSpecies) - the renderer never needs to change for
 * a new species that reuses an existing model.
 *
 * `growth` is used ONLY to estimate a height when the record has no measured
 * height. Estimated heights are always flagged as estimates in the inspector.
 */
export const MODELS = ['palm', 'banana', 'canopy', 'crop'];

const registry = new Map();

export function registerSpecies(id, def) {
  if (!id || typeof id !== 'string') throw new Error('registerSpecies: id must be a non-empty string');
  if (!MODELS.includes(def.model)) throw new Error(`registerSpecies(${id}): model must be one of ${MODELS.join(', ')}`);
  registry.set(id, {
    id,
    label: def.label ?? id,
    latin: def.latin ?? '',
    model: def.model,
    assetId: def.assetId ?? null,
    growth: { base: 1, perYear: 0.3, max: 5, ...(def.growth ?? {}) },
    frondCount: def.frondCount ?? 14,
    leafCount: def.leafCount ?? 8,
    trunkRadiusM: def.trunkRadiusM ?? 0.35,
    crownSpreadM: def.crownSpreadM ?? 3,
    bunchesPerPlant: def.bunchesPerPlant ?? 3,
    colors: { ...(def.colors ?? {}) },
  });
  return registry.get(id);
}

export function getSpecies(id) {
  return registry.get(id) ?? null;
}

export function listSpecies() {
  return [...registry.values()];
}

/** Estimated height in metres from age; clamped to the species maximum. */
export function estimateHeight(species, ageYears) {
  const g = species.growth;
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  return Math.min(g.max, g.base + g.perYear * age);
}

// Built-in species. Colours are presentation defaults, not agronomic data.
registerSpecies('date_palm', {
  label: 'Date Palm', latin: 'Phoenix dactylifera', model: 'palm',
  assetId: 'sarina.agriculture.date-palm.phoenix-dactylifera.v1',
  growth: { base: 1.2, perYear: 0.65, max: 12 }, frondCount: 14, trunkRadiusM: 0.36,
  crownSpreadM: 4.6, bunchesPerPlant: 3,
  colors: { trunk: '#967653', frond: '#2e6b36', fruit: '#d97706' },
});
registerSpecies('banana', {
  label: 'Banana', latin: 'Musa spp.', model: 'banana',
  growth: { base: 0.9, perYear: 0.45, max: 4.5 }, leafCount: 8, trunkRadiusM: 0.14,
  colors: { stem: '#6e8548', leaf: '#439e32', bunch: '#84cc16' },
});
registerSpecies('citrus', {
  label: 'Citrus', latin: 'Citrus spp.', model: 'canopy',
  growth: { base: 1.5, perYear: 0.4, max: 6 }, trunkRadiusM: 0.18, crownSpreadM: 3.2,
  colors: { canopy: '#3f7d3a', trunk: '#5b4632' },
});
registerSpecies('olive', {
  label: 'Olive', latin: 'Olea europaea', model: 'canopy',
  growth: { base: 1.5, perYear: 0.25, max: 8 }, trunkRadiusM: 0.22, crownSpreadM: 4,
  colors: { canopy: '#6b7f4a', trunk: '#6b5a48' },
});
registerSpecies('grape', {
  label: 'Grapevine', latin: 'Vitis vinifera', model: 'crop',
  growth: { base: 0.9, perYear: 0, max: 1.8 }, colors: { canopy: '#4d7c3a' },
});
registerSpecies('annual', {
  label: 'Annual crop', latin: '', model: 'crop',
  growth: { base: 0.5, perYear: 0, max: 0.9 }, colors: { canopy: '#7a9a3a' },
});