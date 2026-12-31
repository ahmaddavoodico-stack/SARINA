export { createFarmEngine } from './api/farmEngine.js';
export { prepareFarm, SCHEMA_VERSION, SUPPORTED_SCHEMA_VERSIONS } from './schema/prepare.js';
export { registerSpecies, getSpecies, getSpeciesProfile, listSpecies, estimateHeight } from './planting/species.js';
export { ENGINE_VERSION } from './version.js';
export { createProjection } from './geo/projection.js';
export { area as polygonArea, containsPoint } from './geo/polygon.js';
export { triangulate } from './geo/triangulate.js';
export { createRng, hashSeed } from './core/rng.js';export { forecastPlantPhenology } from './planting/phenology.js';

export { classifyPointAgainstBoundary, reconcileSpatialAssets } from './geo/spatialReconciliation.js';
export { detectLowVegetationClusters } from './geo/lowVegetation.js';
