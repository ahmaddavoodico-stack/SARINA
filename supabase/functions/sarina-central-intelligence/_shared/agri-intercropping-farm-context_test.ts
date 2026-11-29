import { assertEquals } from "jsr:@std/assert@1.0.14";
import { buildIntercroppingFarmContext } from "./agri-intercropping-farm-context.ts";

Deno.test("farmer-reported poor drainage and limited water create conservative stops", () => {
  const result = buildIntercroppingFarmContext({
    land: {
      location: { latitude: 30.2, longitude: 48.3 },
      farmer_reports: [{
        verification: "self_reported_not_verified",
        payload: {
          drainage_status: "نامناسب",
          water_availability: "محدود",
          soil_texture: "خاک رسی سنگین",
        },
      }],
      soil_tests: [],
      water_tests: [],
    },
    cropCode: "date_palm",
    varietyCode: "barhi",
    question: "کشت ترکیبی موز و نخل",
  });

  assertEquals(result.context.drainageStatus, "inadequate");
  assertEquals(result.context.waterAvailability, "limited");
  assertEquals(result.context.waterQualityKnown, false);
  assertEquals(result.context.primaryCultivar, "Barhi");
  assertEquals(result.context.region, null);
  assertEquals(result.quality.soil_texture, "farmer_report");
  assertEquals(result.quality.drainage, "reported_inadequate");
});

Deno.test("absence of a drainage complaint never certifies adequate drainage", () => {
  const result = buildIntercroppingFarmContext({
    land: {
      location: { latitude: 30.2, longitude: 48.3 },
      farmer_reports: [{ payload: { soil_texture: "clay" } }],
      soil_tests: [],
      water_tests: [],
    },
    cropCode: "date_palm",
    varietyCode: "barhi",
    question: "کشت ترکیبی",
  });
  assertEquals(result.context.drainageStatus, "unknown");
  assertEquals(result.context.waterAvailability, "unknown");
  assertEquals(result.context.region, null);
  assertEquals(result.evidence.some((line) => line.includes("نبود گزارش مشکل به معنی مناسب بودن نیست")), true);
});

Deno.test("only a laboratory soil record outranks farmer-reported soil texture", () => {
  const result = buildIntercroppingFarmContext({
    land: {
      farmer_reports: [{ payload: { soil_texture: "sandy" } }],
      soil_tests: [{
        provenance: "laboratory_record",
        soil_texture: "clay loam",
      }],
      water_tests: [],
    },
    cropCode: "date_palm",
    varietyCode: "barhi",
    question: "ground cover crop",
  });
  assertEquals(result.context.soilTexture, "clay loam");
  assertEquals(result.quality.soil_texture, "laboratory");
  assertEquals(result.context.objective, "ground_cover");
});

Deno.test("water quality is known only from laboratory EC plus a secondary indicator", () => {
  const weak = buildIntercroppingFarmContext({
    land: {
      farmer_reports: [],
      soil_tests: [],
      water_tests: [{ provenance: "laboratory_record", ec_ds_m: 2.1 }],
    },
    cropCode: "date_palm",
    varietyCode: "barhi",
    question: "کشت ترکیبی",
  });
  const adequateEvidence = buildIntercroppingFarmContext({
    land: {
      farmer_reports: [],
      soil_tests: [],
      water_tests: [{ provenance: "laboratory_record", ec_ds_m: 2.1, sar: 4.2 }],
    },
    cropCode: "date_palm",
    varietyCode: "barhi",
    question: "کشت ترکیبی",
  });
  assertEquals(weak.context.waterQualityKnown, false);
  assertEquals(adequateEvidence.context.waterQualityKnown, true);
});

Deno.test("cultivar and objective are not invented when not explicitly identifiable", () => {
  const result = buildIntercroppingFarmContext({
    land: { farmer_reports: [], soil_tests: [], water_tests: [] },
    cropCode: "date_palm",
    varietyCode: null,
    question: "لطفاً وضعیت مزرعه را بررسی کن",
  });
  assertEquals(result.context.primaryCultivar, null);
  assertEquals(result.context.objective, null);
});
