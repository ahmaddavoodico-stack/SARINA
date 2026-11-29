import type { IntercroppingFarmContext } from "./agri-intercropping.ts";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalized(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function findExplicitValue(
  value: unknown,
  keys: Set<string>,
  depth = 0,
): unknown {
  if (depth > 6) return undefined;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 40)) {
      const found = findExplicitValue(item, keys, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  for (const [key, child] of Object.entries(value)) {
    if (keys.has(key.toLowerCase()) && child !== null && child !== undefined) return child;
  }
  for (const child of Object.values(value)) {
    if (isRecord(child) || Array.isArray(child)) {
      const found = findExplicitValue(child, keys, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

function classifyStatus(value: unknown, positive: string[], negative: string[]): "positive" | "negative" | "unknown" {
  const text = normalized(value);
  if (!text) return "unknown";
  if (negative.some((item) => text.includes(item))) return "negative";
  if (positive.some((item) => text === item || text.includes(item))) return "positive";
  return "unknown";
}

function latestRecord(rows: unknown[], predicate: (row: RecordValue) => boolean): RecordValue | null {
  return rows.find((row) => isRecord(row) && predicate(row)) as RecordValue | undefined ?? null;
}

export type IntercroppingFarmContextBuild = {
  context: IntercroppingFarmContext;
  evidence: string[];
  quality: {
    region: "verified" | "missing";
    soil_texture: "laboratory" | "farmer_report" | "missing";
    drainage: "reported_inadequate" | "verified_adequate" | "unknown";
    water_availability: "reported_limited" | "verified_adequate" | "unknown";
    water_quality: "laboratory" | "missing";
    cultivar: "farm_crop_profile" | "missing";
    objective: "question_intent" | "missing";
  };
};

/**
 * Build a conservative intercropping context from the authenticated farm-land
 * payload. Never infer region from coordinates, drainage adequacy from absence
 * of complaints, or water sufficiency from the presence of an irrigation system.
 */
export function buildIntercroppingFarmContext(input: {
  land: unknown;
  cropCode: string | null;
  varietyCode: string | null;
  question: string;
}): IntercroppingFarmContextBuild {
  const land = isRecord(input.land) ? input.land : {};
  const location = isRecord(land.location) ? land.location : {};
  const farm = isRecord(land.farm) ? land.farm : {};
  const soilTests = Array.isArray(land.soil_tests) ? land.soil_tests : [];
  const waterTests = Array.isArray(land.water_tests) ? land.water_tests : [];
  const reports = Array.isArray(land.farmer_reports) ? land.farmer_reports : [];
  const reportPayloads = reports.filter(isRecord).map((row) => row.payload).filter(Boolean);

  const regionValue = [farm.region_name, farm.region, farm.region_code, location.region_name, location.region]
    .find((value) => typeof value === "string" && value.trim());
  const region = typeof regionValue === "string" ? regionValue.trim() : null;

  const labSoil = latestRecord(soilTests, (row) =>
    row.provenance === "laboratory_record" &&
    typeof row.soil_texture === "string" && row.soil_texture.trim().length > 0
  );
  const reportedSoil = findExplicitValue(reportPayloads, new Set(["soil_texture", "soiltexture", "soil_type", "soil_description"]));
  const soilTexture = typeof labSoil?.soil_texture === "string"
    ? labSoil.soil_texture
    : typeof reportedSoil === "string" && reportedSoil.trim() ? reportedSoil.trim() : null;

  const drainageRaw = findExplicitValue(reportPayloads, new Set([
    "drainage_status", "drainage_condition", "drainage_quality",
  ]));
  const drainageClass = classifyStatus(
    drainageRaw,
    ["adequate", "good", "suitable", "کافی", "مناسب"],
    ["inadequate", "poor", "blocked", "waterlogged", "ضعیف", "نامناسب", "گرفتگی", "آبماندگی", "آب‌ماندگی"],
  );
  // A farmer report can raise a conservative stop, but cannot certify good drainage.
  const drainageStatus = drainageClass === "negative" ? "inadequate" as const : "unknown" as const;

  const waterRaw = findExplicitValue(reportPayloads, new Set([
    "water_availability", "water_supply_status", "irrigation_water_availability",
  ]));
  const waterClass = classifyStatus(
    waterRaw,
    ["adequate", "sufficient", "reliable", "کافی", "مطمئن"],
    ["limited", "scarce", "insufficient", "shortage", "کمبود", "محدود", "ناکافی"],
  );
  const waterAvailability = waterClass === "negative" ? "limited" as const : "unknown" as const;

  const labWater = latestRecord(waterTests, (row) => {
    if (row.provenance !== "laboratory_record") return false;
    const hasEc = typeof row.ec_ds_m === "number" && Number.isFinite(row.ec_ds_m);
    const hasSecondary = ["sar", "chloride_mg_l", "boron_mg_l", "tds_mg_l"].some((key) =>
      typeof row[key] === "number" && Number.isFinite(row[key] as number)
    );
    return hasEc && hasSecondary;
  });

  const cultivar = input.cropCode === "date_palm" && input.varietyCode === "barhi" ? "Barhi" : null;
  const question = normalized(input.question);
  let objective: string | null = null;
  if (/ground cover|cover crop|کود سبز|پوشش خاک|گیاه پوششی|زیرکشت/.test(question)) objective = "ground_cover";
  else if (/nitrogen fixation|نیتروژن|تثبیت ازت/.test(question)) objective = "nitrogen_fixation";
  else if (/soil organic matter|مواد آلی|بهبود خاک/.test(question)) objective = "soil_organic_matter";
  else if (/market crop|additional crop|محصول دوم|درآمد|فروش محصول/.test(question)) objective = "additional_market_crop";
  else if (/pollinator|گرده.?افشان|حشرات مفید/.test(question)) objective = "pollinator_support";
  else if (/pest management|کنترل آفت|مدیریت آفت/.test(question)) objective = "pest_management_research";

  const quality: IntercroppingFarmContextBuild["quality"] = {
    region: region ? "verified" : "missing",
    soil_texture: labSoil ? "laboratory" : soilTexture ? "farmer_report" : "missing",
    drainage: drainageClass === "negative" ? "reported_inadequate" : "unknown",
    water_availability: waterClass === "negative" ? "reported_limited" : "unknown",
    water_quality: labWater ? "laboratory" : "missing",
    cultivar: cultivar ? "farm_crop_profile" : "missing",
    objective: objective ? "question_intent" : "missing",
  };

  const evidence = [
    "منطقه: " + (region ? region + " (ثبت‌شده در پروفایل مزرعه)" : "نامشخص؛ مختصات به‌تنهایی به نام منطقه تبدیل نشده است"),
    "بافت خاک: " + (soilTexture ? soilTexture + (labSoil ? " (آزمایشگاهی)" : " (گزارش کشاورز؛ تأیید آزمایشگاهی نیست)") : "ثبت نشده"),
    "زهکشی: " + (drainageClass === "negative" ? "گزارش نامناسب؛ به‌عنوان مانع احتیاطی در نظر گرفته شد" : "تأیید نشده؛ نبود گزارش مشکل به معنی مناسب بودن نیست"),
    "دسترسی آب: " + (waterClass === "negative" ? "گزارش محدودیت؛ مانع احتیاطی" : "کفایت آب تأیید نشده"),
    "کیفیت آب: " + (labWater ? "آزمایش معتبر با EC و شاخص تکمیلی موجود" : "آزمایش معتبر کافی موجود نیست"),
    "رقم: " + (cultivar ? "برحی؛ از پروفایل محصول مزرعه" : "رقم قابل تشخیص نیست"),
    "هدف: " + (objective ?? "از متن درخواست به‌طور روشن قابل تشخیص نیست"),
  ];

  return {
    context: {
      region,
      soilTexture,
      drainageStatus,
      waterAvailability,
      waterQualityKnown: !!labWater,
      primaryCultivar: cultivar,
      objective,
    },
    evidence,
    quality,
  };
}
