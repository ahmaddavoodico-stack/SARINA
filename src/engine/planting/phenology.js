/**
 * Evidence-gated, region-specific phenology forecasting.
 *
 * The engine deliberately contains no universal crop calendar. Forecasts are
 * possible only when an approved species/cultivar/region profile is supplied.
 * Actual weather observations replace regional-normal estimates day by day.
 */
const DAY_MS = 86400000;
const MODEL_VERSION = 'regional-gdd-v1';

function dayNumber(value) {
  const ms = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(ms) ? Math.floor(ms / DAY_MS) : null;
}

function validDate(value) {
  return typeof value === 'string' && dayNumber(value) !== null;
}

function dailyGdd(row, baseTempC) {
  if (Number.isFinite(row.meanC)) return Math.max(0, row.meanC - baseTempC);
  if (Number.isFinite(row.minC) && Number.isFinite(row.maxC)) {
    return Math.max(0, ((row.minC + row.maxC) / 2) - baseTempC);
  }
  return null;
}

function addDays(date, days) {
  const d = new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS);
  return d.toISOString().slice(0, 10);
}

/**
 * @param {object} input
 * @param {object} input.profile Approved regional model with GDD stage thresholds.
 * @param {string} input.seasonStartDate First day of the current crop cycle.
 * @param {string} input.asOfDate Forecast reference date.
 * @param {Array<{date:string,minC?:number,maxC?:number,meanC?:number}>} input.dailyTemperatures
 * @param {string|null} input.cultivar The mapped plant's cultivar, when known.
 */
export function forecastPlantPhenology(input = {}) {
  const profile = input.profile;
  const fail = (reason) => ({ status: 'unavailable', reason, modelVersion: MODEL_VERSION });
  if (!profile || profile.status !== 'approved') return fail('regional_profile_not_approved');
  if (typeof profile.speciesId !== 'string' || !profile.speciesId) return fail('species_profile_missing');
  if (profile.cultivar && input.cultivar && profile.cultivar !== input.cultivar) return fail('cultivar_mismatch');
  if (!validDate(input.seasonStartDate) || !validDate(input.asOfDate)) return fail('season_dates_invalid');
  if (dayNumber(input.asOfDate) < dayNumber(input.seasonStartDate)) return fail('as_of_before_season');
  if (!Number.isFinite(profile.baseTempC) || !Number.isFinite(profile.normalDailyGdd) || profile.normalDailyGdd <= 0) {
    return fail('regional_temperature_model_missing');
  }
  if (!Array.isArray(profile.stages) || !profile.stages.length || !Array.isArray(profile.evidenceRefs) || !profile.evidenceRefs.length) {
    return fail('stage_thresholds_or_evidence_missing');
  }

  const stages = [...profile.stages].sort((a, b) => a.thresholdGdd - b.thresholdGdd);
  if (stages.some((s, i) => typeof s.key !== 'string' || !Number.isFinite(s.thresholdGdd) || s.thresholdGdd < 0 || (i && s.thresholdGdd <= stages[i - 1].thresholdGdd))) {
    return fail('stage_thresholds_invalid');
  }

  const start = dayNumber(input.seasonStartDate);
  const end = dayNumber(input.asOfDate);
  const elapsedDays = end - start + 1;
  const observations = new Map();
  for (const row of Array.isArray(input.dailyTemperatures) ? input.dailyTemperatures : []) {
    if (!row || !validDate(row.date)) continue;
    const day = dayNumber(row.date);
    if (day < start || day > end || observations.has(row.date)) continue;
    const gdd = dailyGdd(row, profile.baseTempC);
    if (gdd !== null) observations.set(row.date, gdd);
  }

  let accumulatedGdd = 0;
  for (let day = start; day <= end; day++) {
    const date = addDays(input.seasonStartDate, day - start);
    accumulatedGdd += observations.has(date) ? observations.get(date) : profile.normalDailyGdd;
  }
  const coverage = observations.size / elapsedDays;
  const currentIndex = stages.reduce((found, stage, index) => stage.thresholdGdd <= accumulatedGdd ? index : found, -1);
  const currentStage = currentIndex >= 0 ? stages[currentIndex] : null;
  const nextStage = stages[currentIndex + 1] ?? null;
  const confidenceScore = Math.max(0.2, Math.min(0.9,
    0.35 + (coverage * 0.4) + (profile.evidenceRefs.length >= 2 ? 0.15 : 0) + (profile.cultivar && input.cultivar === profile.cultivar ? 0.1 : 0)
  ));
  const daysToNext = nextStage ? Math.max(0, Math.ceil((nextStage.thresholdGdd - accumulatedGdd) / profile.normalDailyGdd)) : null;
  const uncertainty = Math.max(1, Math.ceil(profile.timingUncertaintyDays ?? 7));

  return {
    status: 'forecast',
    speciesId: profile.speciesId,
    cultivar: profile.cultivar ?? input.cultivar ?? null,
    regionId: profile.regionId ?? null,
    stage: currentStage?.key ?? 'pre_threshold',
    nextStage: nextStage?.key ?? null,
    accumulatedGdd: Math.round(accumulatedGdd * 10) / 10,
    weatherCoverage: Math.round(coverage * 100),
    confidence: confidenceScore >= 0.75 ? 'high' : confidenceScore >= 0.5 ? 'medium' : 'low',
    confidenceScore: Math.round(confidenceScore * 100) / 100,
    nextStageWindow: nextStage ? {
      from: addDays(input.asOfDate, Math.max(0, daysToNext - uncertainty)),
      to: addDays(input.asOfDate, daysToNext + uncertainty),
    } : null,
    seasonStartDate: input.seasonStartDate,
    asOfDate: input.asOfDate,
    // Allow deterministic replay/tests; production callers may omit this and use wall-clock time.
    generatedAt: typeof input.generatedAt === 'string' && Number.isFinite(Date.parse(input.generatedAt))
      ? new Date(input.generatedAt).toISOString()
      : new Date().toISOString(),
    source: 'regional-climate-model',
    evidenceRefs: [...profile.evidenceRefs],
    modelVersion: MODEL_VERSION,
    confirmed: false,
  };
}
