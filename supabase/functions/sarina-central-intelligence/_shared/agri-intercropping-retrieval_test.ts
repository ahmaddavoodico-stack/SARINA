import { assertEquals } from "jsr:@std/assert@1.0.14";
import {
  buildIntercroppingPromptContext,
  retrievePublishedIntercroppingAssessments,
} from "./agri-intercropping-retrieval.ts";

const publishedRelation = {
  relation_slug: "intercrop.date-palm.banana",
  status: "published",
  relation_payload: {
    id: "intercrop.date-palm.banana",
    status: "published",
    primary_crop_id: "date-palm.barhi",
    companion_plant_id: "banana.musa-spp",
    objective: ["additional_market_crop"],
    compatibility: {
      status: "conditionally_supported",
      rationale: "Only under verified drainage and adequate water supply.",
      hard_constraints: ["Do not proceed under inadequate drainage."],
      conditions: ["Confirm water quality.", "Map spacing."],
      confidence: "moderate",
      evidence_grade: "B",
    },
    context: {
      region_scope: "Not yet regionally validated",
      soil_textures: ["well-drained"],
      drainage_context: "Must be adequate",
      water_availability: "Must support both crops",
      water_quality: "Unknown; test required",
      cultivar_scope: ["Barhi"],
    },
    provenance: {
      sources: [{ title: "Example source", source_url: "https://example.org/source" }],
    },
  },
};

function queryClient(data: unknown, error: unknown = null) {
  const query = {
    from(_table: string) { return this; },
    select(_columns: string) { return this; },
    eq(_column: string, _value: unknown) { return this; },
    or(_expression: string) { return this; },
    limit(_count: number) { return Promise.resolve({ data, error }); },
  };
  return query;
}

Deno.test("intercropping retrieval skips unknown crop or cultivar scope", async () => {
  const result = await retrievePublishedIntercroppingAssessments(queryClient([]), {
    cropCode: "date_palm",
    varietyCode: null,
  });
  assertEquals(result.status, "skipped_no_crop_scope");
  assertEquals(result.assessments.length, 0);
});

Deno.test("only published runtime relations are evaluated and missing context remains explicit", async () => {
  const result = await retrievePublishedIntercroppingAssessments(
    queryClient([publishedRelation]),
    { cropCode: "date_palm", varietyCode: "barhi" },
  );
  assertEquals(result.status, "matched");
  assertEquals(result.assessments[0].decision, "insufficient_context");
  assertEquals(result.assessments[0].missingContext.length, 7);
});

Deno.test("retrieval failures fail closed", async () => {
  const result = await retrievePublishedIntercroppingAssessments(
    queryClient(null, { message: "database unavailable" }),
    { cropCode: "date_palm", varietyCode: "barhi" },
  );
  assertEquals(result.status, "unavailable");
  assertEquals(result.assessments.length, 0);
});

Deno.test("prompt context preserves review boundary and evidence", async () => {
  const result = await retrievePublishedIntercroppingAssessments(
    queryClient([publishedRelation]),
    { cropCode: "date_palm", varietyCode: "barhi" },
  );
  const prompt = buildIntercroppingPromptContext(result.assessments);
  assertEquals(prompt.includes("not an automatic planting prescription"), true);
  assertEquals(prompt.includes("https://example.org/source"), true);
});

Deno.test("no published relationship yields a safe evidence-aware fallback", () => {
  const prompt = buildIntercroppingPromptContext(
    [],
    ["Drainage: unknown", "Water quality: missing"],
    "no_match",
  );
  assertEquals(prompt.includes("No applicable published relationship is available"), true);
  assertEquals(prompt.includes("Do not invent compatibility"), true);
  assertEquals(prompt.includes("Drainage: unknown"), true);
});
