import { assertEquals } from "jsr:@std/assert";
import {
  assessIntercroppingCompatibility,
  type IntercroppingRelation,
} from "./agri-intercropping.ts";

const relation: IntercroppingRelation = {
  id: "intercrop.date-palm.banana",
  status: "published",
  primary_crop_id: "date-palm.barhi",
  companion_plant_id: "banana.musa-spp",
  objective: ["additional_market_crop"],
  compatibility: {
    status: "conditionally_supported",
    rationale: "Banana may be considered only where water, drainage, cultivar and layout conditions are verified.",
    hard_constraints: ["Adequate drainage", "Adequate water"],
    conditions: ["Verify soil and irrigation-water salinity", "Measure crop spacing"],
    confidence: "moderate",
    evidence_grade: "B",
  },
  context: {
    region_scope: "Not yet regionally validated",
    soil_textures: ["well-drained soils"],
    drainage_context: "Adequate drainage required",
    water_availability: "Must support both crops",
    water_quality: "Test required",
    cultivar_scope: ["Barhi"],
  },
  provenance: {
    sources: [{ title: "FAO date palm irrigation", source_url: "https://www.fao.org/4/Y4360E/y4360e0b.htm" }],
    evidence_grade: "B",
  },
};

const completeFarm = {
  region: "pilot-region",
  soilTexture: "clay",
  drainageStatus: "adequate" as const,
  waterAvailability: "adequate" as const,
  waterQualityKnown: true,
  primaryCultivar: "Barhi",
  objective: "additional_market_crop",
};

Deno.test("draft relations are never recommended", () => {
  const result = assessIntercroppingCompatibility(
    { ...relation, status: "draft" },
    completeFarm,
  );
  assertEquals(result.decision, "not_published");
});

Deno.test("insufficient farm context blocks a definitive assessment", () => {
  const result = assessIntercroppingCompatibility(relation, {
    primaryCultivar: "Barhi",
    objective: "additional_market_crop",
  });
  assertEquals(result.decision, "insufficient_context");
  assertEquals(result.missingContext.includes("وضعیت زهکشی"), true);
  assertEquals(result.missingContext.includes("کیفیت آب آبیاری"), true);
});

Deno.test("inadequate drainage is a hard stop for banana intercropping", () => {
  const result = assessIntercroppingCompatibility(relation, {
    ...completeFarm,
    drainageStatus: "inadequate",
  });
  assertEquals(result.decision, "not_recommended");
  assertEquals(result.hardStops.length > 0, true);
});

Deno.test("conditional relationship remains a specialist review, not an automatic prescription", () => {
  const result = assessIntercroppingCompatibility(relation, completeFarm);
  assertEquals(result.decision, "conditional_review");
  assertEquals(result.evidence.length, 1);
  assertEquals(result.conditionsToVerify.length, 2);
});

Deno.test("a limited water supply blocks a relationship with unresolved water competition", () => {
  const result = assessIntercroppingCompatibility(relation, {
    ...completeFarm,
    waterAvailability: "limited",
  });
  assertEquals(result.decision, "not_recommended");
  assertEquals(result.hardStops.length, 1);
});
