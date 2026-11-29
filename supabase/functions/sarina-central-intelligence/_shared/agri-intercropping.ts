export type IntercroppingCompatibility =
  | "supported"
  | "conditionally_supported"
  | "neutral_or_unproven"
  | "competitive_or_risky"
  | "not_recommended"
  | "unknown";

export type IntercroppingRelation = {
  id: string;
  status: string;
  primary_crop_id: string;
  companion_plant_id: string;
  objective: string[];
  compatibility: {
    status: IntercroppingCompatibility;
    rationale: string;
    hard_constraints: string[];
    conditions: string[];
    confidence?: string;
    evidence_grade?: string;
  };
  context: {
    region_scope: string;
    soil_textures?: string[];
    drainage_context?: string | null;
    water_availability?: string | null;
    water_quality?: string | null;
    cultivar_scope?: string[];
  };
  provenance?: {
    sources?: Array<{ title: string; source_url: string }>;
    evidence_grade?: string;
  };
};

export type IntercroppingFarmContext = {
  region?: string | null;
  soilTexture?: string | null;
  drainageStatus?: "adequate" | "inadequate" | "unknown";
  waterAvailability?: "adequate" | "limited" | "unknown";
  waterQualityKnown?: boolean;
  primaryCultivar?: string | null;
  objective?: string | null;
};

export type IntercroppingAssessment = {
  relationId: string;
  decision: "eligible_for_review" | "conditional_review" | "not_recommended" | "insufficient_context" | "not_published";
  compatibility: IntercroppingCompatibility;
  reasons: string[];
  missingContext: string[];
  hardStops: string[];
  conditionsToVerify: string[];
  evidence: Array<{ title: string; source_url: string }>;
};

/**
 * Conservative screening only. This is not an agronomic prescription or a
 * weighted suitability score. Published status and critical site constraints
 * are checked before a relationship can be proposed for specialist review.
 */
export function assessIntercroppingCompatibility(
  relation: IntercroppingRelation,
  farm: IntercroppingFarmContext,
): IntercroppingAssessment {
  const reasons: string[] = [];
  const missingContext: string[] = [];
  const hardStops: string[] = [];
  const conditionsToVerify = [...(relation.compatibility.conditions ?? [])];

  if (relation.status !== "published") {
    return {
      relationId: relation.id,
      decision: "not_published",
      compatibility: relation.compatibility.status,
      reasons: ["رابطه کشت ترکیبی هنوز منتشر و تأیید نشده است."],
      missingContext,
      hardStops,
      conditionsToVerify,
      evidence: relation.provenance?.sources ?? [],
    };
  }

  if (!farm.region) missingContext.push("منطقه و پهنه اقلیمی مزرعه");
  if (!farm.soilTexture) missingContext.push("بافت خاک مزرعه");
  if (!farm.drainageStatus || farm.drainageStatus === "unknown") missingContext.push("وضعیت زهکشی");
  if (!farm.waterAvailability || farm.waterAvailability === "unknown") missingContext.push("میزان دسترسی به آب");
  if (farm.waterQualityKnown !== true) missingContext.push("کیفیت آب آبیاری");
  if (!farm.primaryCultivar) missingContext.push("رقم محصول اصلی");
  if (!farm.objective) missingContext.push("هدف کشت ترکیبی");

  if (farm.drainageStatus === "inadequate") {
    hardStops.push("زهکشی نامناسب: پیش از بررسی کشت همراه باید مشکل زهکشی ارزیابی و اصلاح شود.");
  }
  if (farm.waterAvailability === "limited" && relation.compatibility.status !== "supported") {
    hardStops.push("محدودیت آب با رابطه‌ای که نیاز آبی یا رقابت آن اثبات نشده سازگار نیست.");
  }
  if (farm.waterAvailability === "limited" && relation.compatibility.status === "supported") {
    hardStops.push("حتی رابطه دارای شواهد نیز در شرایط کم‌آبی بدون ارزیابی رقابت آبی قابل توصیه نیست.");
  }

  if (relation.context.region_scope !== "Not yet regionally validated" &&
      farm.region && !relation.context.region_scope.toLowerCase().includes(farm.region.toLowerCase())) {
    reasons.push("دامنه منطقه‌ای رکورد با منطقه مزرعه تطبیق قطعی ندارد.");
    missingContext.push("تأیید اعتبار منطقه‌ای رابطه");
  }

  if (relation.context.cultivar_scope?.length &&
      farm.primaryCultivar &&
      !relation.context.cultivar_scope.some((value) =>
        value.toLowerCase() === farm.primaryCultivar!.toLowerCase()
      )) {
    reasons.push("رقم محصول اصلی خارج از دامنه رقم‌های ثبت‌شده در این رابطه است.");
    missingContext.push("منبع معتبر برای رقم محصول اصلی");
  }

  if (farm.objective && relation.objective.length &&
      !relation.objective.includes(farm.objective)) {
    reasons.push("هدف انتخاب‌شده در اهداف ثبت‌شده این رابطه وجود ندارد.");
  }

  if (hardStops.length || relation.compatibility.status === "not_recommended") {
    return {
      relationId: relation.id,
      decision: "not_recommended",
      compatibility: relation.compatibility.status,
      reasons: [...reasons, relation.compatibility.rationale],
      missingContext,
      hardStops,
      conditionsToVerify,
      evidence: relation.provenance?.sources ?? [],
    };
  }

  if (relation.compatibility.status === "unknown" ||
      relation.compatibility.status === "neutral_or_unproven" ||
      relation.compatibility.status === "competitive_or_risky") {
    reasons.push("شواهد فعلی برای پیشنهاد مثبت کافی نیست؛ فقط بررسی پژوهشی/محدود با متخصص ممکن است.");
  } else {
    reasons.push(relation.compatibility.rationale);
  }

  const unresolved = missingContext.length > 0;
  const decision = unresolved
    ? "insufficient_context"
    : relation.compatibility.status === "conditionally_supported" ||
        relation.compatibility.status === "neutral_or_unproven" ||
        relation.compatibility.status === "competitive_or_risky" ||
        relation.compatibility.status === "unknown"
      ? "conditional_review"
      : "eligible_for_review";

  return {
    relationId: relation.id,
    decision,
    compatibility: relation.compatibility.status,
    reasons,
    missingContext,
    hardStops,
    conditionsToVerify,
    evidence: relation.provenance?.sources ?? [],
  };
}
