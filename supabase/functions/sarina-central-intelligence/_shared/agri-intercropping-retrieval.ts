import {
  assessIntercroppingCompatibility,
  type IntercroppingFarmContext,
  type IntercroppingRelation,
  type IntercroppingAssessment,
} from "./agri-intercropping.ts";

export type IntercroppingRetrievalResult = {
  status: "matched" | "no_match" | "unavailable" | "skipped_no_crop_scope";
  assessments: IntercroppingAssessment[];
};

type RelationQueryClient = {
  from(table: string): any;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRelation(value: unknown, slug: unknown, status: unknown): IntercroppingRelation | null {
  if (!isRecord(value) || typeof slug !== "string" || typeof status !== "string") return null;
  const compatibility = value.compatibility;
  const context = value.context;
  if (!isRecord(compatibility) || !isRecord(context) ||
      typeof value.primary_crop_id !== "string" ||
      typeof value.companion_plant_id !== "string" ||
      !Array.isArray(value.objective) ||
      typeof compatibility.status !== "string" ||
      typeof compatibility.rationale !== "string" ||
      typeof context.region_scope !== "string") return null;

  const allowed = new Set([
    "supported", "conditionally_supported", "neutral_or_unproven",
    "competitive_or_risky", "not_recommended", "unknown",
  ]);
  if (!allowed.has(compatibility.status)) return null;

  const provenance = isRecord(value.provenance) ? value.provenance : {};
  const sources = Array.isArray(provenance.sources)
    ? provenance.sources.filter((item) => isRecord(item) &&
      typeof item.title === "string" && typeof item.source_url === "string")
      .map((item) => ({ title: String(item.title), source_url: String(item.source_url) }))
    : [];

  return {
    id: slug,
    status,
    primary_crop_id: value.primary_crop_id,
    companion_plant_id: value.companion_plant_id,
    objective: value.objective.filter((item): item is string => typeof item === "string"),
    compatibility: {
      status: compatibility.status as IntercroppingRelation["compatibility"]["status"],
      rationale: compatibility.rationale,
      hard_constraints: Array.isArray(compatibility.hard_constraints)
        ? compatibility.hard_constraints.filter((item): item is string => typeof item === "string") : [],
      conditions: Array.isArray(compatibility.conditions)
        ? compatibility.conditions.filter((item): item is string => typeof item === "string") : [],
      confidence: typeof compatibility.confidence === "string" ? compatibility.confidence : undefined,
      evidence_grade: typeof compatibility.evidence_grade === "string" ? compatibility.evidence_grade : undefined,
    },
    context: {
      region_scope: context.region_scope,
      soil_textures: Array.isArray(context.soil_textures)
        ? context.soil_textures.filter((item): item is string => typeof item === "string") : [],
      drainage_context: typeof context.drainage_context === "string" ? context.drainage_context : null,
      water_availability: typeof context.water_availability === "string" ? context.water_availability : null,
      water_quality: typeof context.water_quality === "string" ? context.water_quality : null,
      cultivar_scope: Array.isArray(context.cultivar_scope)
        ? context.cultivar_scope.filter((item): item is string => typeof item === "string") : [],
    },
    provenance: { sources },
  };
}

/**
 * Fetch only reviewed, currently published relations visible under the caller's
 * RLS context. The repository remains canonical; this reads its runtime projection.
 */
export async function retrievePublishedIntercroppingAssessments(
  client: RelationQueryClient,
  input: {
    cropCode: string | null;
    varietyCode?: string | null;
    farmContext?: IntercroppingFarmContext;
  },
): Promise<IntercroppingRetrievalResult> {
  if (input.cropCode !== "date_palm" || input.varietyCode !== "barhi") {
    return { status: "skipped_no_crop_scope", assessments: [] };
  }

  try {
    const { data, error } = await client
      .from("sarina_agri_intercropping_relations")
      .select("relation_slug,status,relation_payload")
      .eq("primary_crop_id", "date-palm.barhi")
      .eq("status", "published")
      .or("valid_until.is.null,valid_until.gte." + new Date().toISOString().slice(0, 10))
      .limit(10);

    if (error || !Array.isArray(data)) return { status: "unavailable", assessments: [] };

    const assessments = data
      .map((row: unknown) => {
        if (!isRecord(row)) return null;
        const relation = toRelation(row.relation_payload, row.relation_slug, row.status);
        return relation
          ? assessIntercroppingCompatibility(relation, input.farmContext ?? {})
          : null;
      })
      .filter((item: IntercroppingAssessment | null): item is IntercroppingAssessment => item !== null);

    return {
      status: assessments.length ? "matched" : "no_match",
      assessments,
    };
  } catch {
    return { status: "unavailable", assessments: [] };
  }
}

export function buildIntercroppingPromptContext(
  assessments: IntercroppingAssessment[],
  farmContextEvidence: string[] = [],
  retrievalStatus: IntercroppingRetrievalResult["status"] = "no_match",
): string {
  const farmEvidence = farmContextEvidence.length
    ? "Farm context and provenance:\\n" + farmContextEvidence.join("\\n")
    : "Farm context: missing; do not assume site suitability.";
  if (!assessments.length) {
    return [
      farmEvidence,
      "Published intercropping knowledge lookup: " + retrievalStatus,
      "No applicable published relationship is available. Do not invent compatibility, planting distances, yields, irrigation quantities, fertilizer rates, or pest-control effects.",
      "Offer only general low-risk information, identify missing measurements, and explain that a specific planting decision requires locally reviewed evidence.",
    ].join("\\n\\n").slice(0, 3000);
  }
  return [
    farmEvidence,
    ...assessments.slice(0, 5).map((item) => [
      "Intercropping relation: " + item.relationId,
      "Decision: " + item.decision + "; compatibility: " + item.compatibility,
      "Reasons: " + item.reasons.join(" | "),
      "Missing farm context: " + (item.missingContext.join("، ") || "none recorded"),
      "Hard stops: " + (item.hardStops.join(" | ") || "none"),
      "Conditions to verify: " + (item.conditionsToVerify.join(" | ") || "none"),
      "Evidence: " + item.evidence.map((source) => source.title + " — " + source.source_url).join(" | "),
      "This is a screening result for qualified review, not an automatic planting prescription.",
    ].join("\\n")),
  ].join("\\n\\n").slice(0, 6000);
}
