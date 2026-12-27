/**
 * Species registry: botanical identity and visual growth profile for SARINA.
 * The registry is the shared source for map rendering and plant knowledge.
 * Visual values are modelling defaults, not agronomic prescriptions.
 */
export const MODELS = ['palm', 'banana', 'canopy', 'crop'];
export const CROWN_FORMS = ['rounded', 'upright', 'spreading', 'weeping', 'irregular', 'columnar'];

const PHENOLOGY_STAGES = {
  date_palm: ['vegetative', 'flowering', 'fruit_set', 'kimri', 'khalal', 'rutab', 'tamr', 'harvested'],
  banana: ['establishment', 'vegetative', 'flowering', 'bunch_development', 'mature', 'harvested'],
  grape: ['dormant', 'bud_break', 'vegetative', 'flowering', 'fruit_set', 'bunch_development', 'veraison', 'mature', 'harvested'],
  annual: ['sowing', 'emergence', 'vegetative', 'flowering', 'fruit_set', 'development', 'mature', 'harvested'],
  default: ['dormant', 'bud_break', 'vegetative', 'flowering', 'fruit_set', 'fruit_development', 'mature', 'harvested'],
};

const PHENOLOGY_LABELS = {
  dormant: 'Dormant', sowing: 'Sowing', emergence: 'Emergence',
  establishment: 'Establishment', bud_break: 'Bud break', vegetative: 'Vegetative growth',
  flowering: 'Flowering', fruit_set: 'Fruit set', kimri: 'Kimri',
  khalal: 'Khalal', rutab: 'Rutab', tamr: 'Tamr',
  bunch_development: 'Bunch development', veraison: 'Veraison',
  fruit_development: 'Fruit development', development: 'Crop development',
  mature: 'Mature', harvested: 'Harvested',
};

function phenologyFor(id) {
  const stages = PHENOLOGY_STAGES[id] ?? PHENOLOGY_STAGES.default;
  return {
    stages: stages.map((key) => ({ key, label: PHENOLOGY_LABELS[key] ?? key })),
    requiresConfirmation: true,
    defaultStage: null,
  };
}

const registry = new Map();

function positive(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function registerSpecies(id, def = {}) {
  if (!id || typeof id !== 'string') throw new Error('registerSpecies: id must be a non-empty string');
  if (!MODELS.includes(def.model)) throw new Error(`registerSpecies(${id}): model must be one of ${MODELS.join(', ')}`);

  const growth = {
    base: positive(def.growth?.base, 1),
    perYear: Number.isFinite(def.growth?.perYear) && def.growth.perYear >= 0 ? def.growth.perYear : 0.3,
    max: positive(def.growth?.max, 5),
  };
  growth.max = Math.max(growth.base, growth.max);

  const morphology = {
    growthHabit: def.morphology?.growthHabit ?? 'tree',
    leafType: def.morphology?.leafType ?? 'simple',
    evergreen: typeof def.morphology?.evergreen === 'boolean' ? def.morphology.evergreen : null,
    crownForm: CROWN_FORMS.includes(def.morphology?.crownForm) ? def.morphology.crownForm : 'rounded',
    crownHeightRatio: positive(def.morphology?.crownHeightRatio, 0.3),
    crownCenterRatio: positive(def.morphology?.crownCenterRatio, 0.62),
    crownAspectX: positive(def.morphology?.crownAspectX, 1),
    crownAspectZ: positive(def.morphology?.crownAspectZ, 1),
  };

  registry.set(id, {
    id,
    label: def.label ?? id,
    latin: def.latin ?? '',
    taxonomy: {
      family: def.taxonomy?.family ?? '',
      genus: def.taxonomy?.genus ?? '',
    },
    morphology,
    visualTraits: Array.isArray(def.visualTraits) ? [...def.visualTraits] : [],
    model: def.model,
    assetId: def.assetId ?? null,
    phenology: phenologyFor(id),
    growth,
    frondCount: def.frondCount ?? 14,
    leafCount: def.leafCount ?? 8,
    trunkRadiusM: positive(def.trunkRadiusM, 0.35),
    crownSpreadM: positive(def.crownSpreadM, 3),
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

/** Stable, renderer-independent botanical profile for a mapped plant. */
export function getSpeciesProfile(id) {
  const sp = getSpecies(id);
  if (!sp) return null;
  return {
    id: sp.id,
    label: sp.label,
    latin: sp.latin,
    taxonomy: { ...sp.taxonomy },
    morphology: { ...sp.morphology },
    visualTraits: [...sp.visualTraits],
    model: sp.model,
    assetId: sp.assetId,
    phenology: { ...sp.phenology, stages: sp.phenology.stages.map((stage) => ({ ...stage })) },
  };
}

/** Estimated height in metres from age; explicitly treated as an estimate. */
export function estimateHeight(species, ageYears) {
  const g = species.growth;
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  return Math.min(g.max, g.base + g.perYear * age);
}

// Built-in catalogue. Morphology and colour values are visual defaults only.
registerSpecies('date_palm', {
  label: 'Date Palm', latin: 'Phoenix dactylifera', model: 'palm',
  taxonomy: { family: 'Arecaceae', genus: 'Phoenix' },
  morphology: { growthHabit: 'palm', leafType: 'pinnate', evergreen: true, crownForm: 'spreading' },
  visualTraits: ['single-stemmed palm', 'feather-shaped fronds', 'terminal crown'],
  assetId: 'sarina.agriculture.date-palm.phoenix-dactylifera.v1',
  growth: { base: 1.2, perYear: 0.65, max: 12 }, frondCount: 14, trunkRadiusM: 0.36,
  crownSpreadM: 4.6, bunchesPerPlant: 3,
  colors: { trunk: '#967653', frond: '#2e6b36', fruit: '#d97706' },
});
registerSpecies('banana', {
  label: 'Banana', latin: 'Musa spp.', model: 'banana',
  taxonomy: { family: 'Musaceae', genus: 'Musa' },
  morphology: { growthHabit: 'giant herbaceous perennial', leafType: 'large simple', evergreen: null, crownForm: 'spreading' },
  visualTraits: ['pseudostem', 'very large broad leaves'],
  growth: { base: 0.9, perYear: 0.45, max: 4.5 }, leafCount: 8, trunkRadiusM: 0.14,
  colors: { stem: '#6e8548', leaf: '#439e32', bunch: '#84cc16' },
});
registerSpecies('citrus', {
  label: 'Citrus', latin: 'Citrus spp.', model: 'canopy',
  taxonomy: { family: 'Rutaceae', genus: 'Citrus' },
  morphology: { growthHabit: 'tree', leafType: 'simple', evergreen: true, crownForm: 'rounded', crownHeightRatio: 0.34 },
  visualTraits: ['dense evergreen foliage', 'rounded orchard crown'],
  growth: { base: 1.5, perYear: 0.4, max: 6 }, trunkRadiusM: 0.18, crownSpreadM: 3.2,
  colors: { canopy: '#3f7d3a', trunk: '#5b4632' },
});
registerSpecies('olive', {
  label: 'Olive', latin: 'Olea europaea', model: 'canopy',
  taxonomy: { family: 'Oleaceae', genus: 'Olea' },
  morphology: { growthHabit: 'tree', leafType: 'simple narrow', evergreen: true, crownForm: 'irregular', crownHeightRatio: 0.28, crownAspectX: 1.12, crownAspectZ: 0.9 },
  visualTraits: ['narrow grey-green leaves', 'irregular open crown'],
  growth: { base: 1.5, perYear: 0.25, max: 8 }, trunkRadiusM: 0.22, crownSpreadM: 4,
  colors: { canopy: '#6b7f4a', trunk: '#6b5a48' },
});
registerSpecies('pomegranate', {
  label: 'Pomegranate', latin: 'Punica granatum', model: 'canopy',
  taxonomy: { family: 'Lythraceae', genus: 'Punica' },
  morphology: { growthHabit: 'small tree or shrub', leafType: 'simple', evergreen: false, crownForm: 'rounded', crownHeightRatio: 0.3, crownAspectX: 1.04, crownAspectZ: 0.96 },
  visualTraits: ['multi-stem tendency', 'slender branches', 'small glossy leaves'],
  growth: { base: 1, perYear: 0.3, max: 5 }, trunkRadiusM: 0.13, crownSpreadM: 2.8,
  colors: { canopy: '#477b3d', trunk: '#765b43' },
});
registerSpecies('fig', {
  label: 'Fig', latin: 'Ficus carica', model: 'canopy',
  taxonomy: { family: 'Moraceae', genus: 'Ficus' },
  morphology: { growthHabit: 'small tree', leafType: 'large lobed', evergreen: false, crownForm: 'spreading', crownHeightRatio: 0.36, crownAspectX: 1.18, crownAspectZ: 1.08 },
  visualTraits: ['broad lobed leaves', 'wide spreading crown'],
  growth: { base: 1.2, perYear: 0.35, max: 7 }, trunkRadiusM: 0.2, crownSpreadM: 4.2,
  colors: { canopy: '#47753c', trunk: '#765b43' },
});
registerSpecies('apple', {
  label: 'Apple', latin: 'Malus domestica', model: 'canopy',
  taxonomy: { family: 'Rosaceae', genus: 'Malus' },
  morphology: { growthHabit: 'deciduous tree', leafType: 'simple', evergreen: false, crownForm: 'rounded', crownHeightRatio: 0.34 },
  visualTraits: ['branched woody trunk', 'rounded orchard crown'],
  growth: { base: 1.3, perYear: 0.35, max: 7 }, trunkRadiusM: 0.2, crownSpreadM: 3.8,
  colors: { canopy: '#477b3d', trunk: '#765b43' },
});
registerSpecies('pear', {
  label: 'Pear', latin: 'Pyrus communis', model: 'canopy',
  taxonomy: { family: 'Rosaceae', genus: 'Pyrus' },
  morphology: { growthHabit: 'deciduous tree', leafType: 'simple', evergreen: false, crownForm: 'upright', crownHeightRatio: 0.4, crownAspectX: 0.86, crownAspectZ: 0.86 },
  visualTraits: ['upright branching habit', 'oval leaves'],
  growth: { base: 1.3, perYear: 0.35, max: 8 }, trunkRadiusM: 0.2, crownSpreadM: 3.6,
  colors: { canopy: '#527b3d', trunk: '#765b43' },
});
registerSpecies('peach', {
  label: 'Peach', latin: 'Prunus persica', model: 'canopy',
  taxonomy: { family: 'Rosaceae', genus: 'Prunus' },
  morphology: { growthHabit: 'deciduous tree', leafType: 'simple narrow', evergreen: false, crownForm: 'spreading', crownHeightRatio: 0.32, crownAspectX: 1.08, crownAspectZ: 1.04 },
  visualTraits: ['slender pointed leaves', 'open spreading crown'],
  growth: { base: 1.2, perYear: 0.35, max: 6 }, trunkRadiusM: 0.18, crownSpreadM: 3.6,
  colors: { canopy: '#4d7b3b', trunk: '#765b43' },
});
registerSpecies('walnut', {
  label: 'Walnut', latin: 'Juglans regia', model: 'canopy',
  taxonomy: { family: 'Juglandaceae', genus: 'Juglans' },
  morphology: { growthHabit: 'large deciduous tree', leafType: 'pinnate compound', evergreen: false, crownForm: 'spreading', crownHeightRatio: 0.38, crownAspectX: 1.18, crownAspectZ: 1.12 },
  visualTraits: ['large compound leaves', 'broad mature crown'],
  growth: { base: 1.5, perYear: 0.45, max: 18 }, trunkRadiusM: 0.32, crownSpreadM: 9,
  colors: { canopy: '#426f37', trunk: '#6b5541' },
});
registerSpecies('grape', {
  label: 'Grapevine', latin: 'Vitis vinifera', model: 'crop',
  taxonomy: { family: 'Vitaceae', genus: 'Vitis' },
  morphology: { growthHabit: 'woody climbing vine', leafType: 'lobed', evergreen: false, crownForm: 'spreading' },
  visualTraits: ['climbing vine', 'lobed leaves', 'trellis-trained'],
  growth: { base: 0.9, perYear: 0, max: 1.8 }, colors: { canopy: '#4d7c3a' },
});
registerSpecies('annual', {
  label: 'Annual crop', latin: '', model: 'crop',
  morphology: { growthHabit: 'annual herb', leafType: 'variable', evergreen: false, crownForm: 'spreading' },
  growth: { base: 0.5, perYear: 0, max: 0.9 }, colors: { canopy: '#7a9a3a' },
});
