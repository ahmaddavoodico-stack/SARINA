import { assertEquals } from "jsr:@std/assert";
import {
  buildAgriKnowledgePromptContext,
  inferAgriKnowledgeScope,
  retrieveAgriKnowledgeCandidates,
  type AgriKnowledgeCandidate,
  type AgriKnowledgeRpcClient,
} from "./agri-knowledge-retrieval.ts";

const candidate: AgriKnowledgeCandidate = {
  entry_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  version_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  topic_slug: "date_palm.pests",
  entry_type: "pest",
  crop_code: "date_palm",
  variety_code: null,
  region_code: null,
  risk_level: "medium",
  answer_mode: "answer_with_caution",
  language_code: "fa",
  confidence: 0.82,
  evidence_grade: "B",
  retrieval_score: 0.35,
  canonical_name: "شپشک سفید خرما",
  scientific_name: "Parlatoria blanchardii",
  summary: "آفت مکنده روی برگ و میوه خرما.",
  symptoms: [{ signs: ["پوشش فلس‌مانند روی برگ"] }],
  differential_diagnosis: [{ condition: "شوری", distinction: "آزمایش آب و خاک لازم است." }],
  causal_factors: [{ factor: "Parlatoria blanchardii" }],
  favorable_conditions: [],
  diagnostic_protocol: [{ step: 1, action: "بازرسی زیر برگچه‌ها" }],
  management_prevention: [{ action: "پایش منظم" }],
  management_cultural: [],
  management_biological: [],
  management_chemical: [],
  safety_and_regulatory_notes: "هیچ دوز سمی توصیه نمی‌شود.",
  yield_impact: { impact_level: "moderate" },
  evidence_references: [{
    source_type: "official",
    title: "FAO Date Palm Pests",
    uri: "https://www.fao.org/4/Y4360E/y4360e0g.htm",
    publisher: "FAO",
    published_at: null,
    accessed_at: "2026-11-30T00:00:00Z",
    valid_until: null,
    locator: "Section 6.1",
    evidence_grade: "B",
  }],
};

Deno.test("crop scope inference recognizes date palm but does not guess unrelated crops", () => {
  assertEquals(inferAgriKnowledgeScope([{ crop_label: "نخل خرما", variety_label: "برحی" }]), {
    cropCode: "date_palm",
    varietyCode: "barhi",
  });
  assertEquals(inferAgriKnowledgeScope([{ payload: { crop_code: "Phoenix dactylifera", variety: "Barhee" } }]), {
    cropCode: "date_palm",
    varietyCode: "barhi",
  });
  assertEquals(inferAgriKnowledgeScope([{ crop_label: "banana", variety_label: "local" }]), {
    cropCode: null,
    varietyCode: null,
  });
  assertEquals(inferAgriKnowledgeScope([{ payload: { crop_type: "date palm", cultivar: "Barhi" } }]), {
    cropCode: "date_palm",
    varietyCode: "barhi",
  });
});

Deno.test("agricultural knowledge retrieval is skipped when crop scope is unknown", async () => {
  let called = false;
  const client: AgriKnowledgeRpcClient = {
    rpc: () => {
      called = true;
      return Promise.resolve({ data: [], error: null });
    },
  };
  const result = await retrieveAgriKnowledgeCandidates(client, {
    question: "زرد شدن برگ",
    language: "fa",
    cropCode: null,
  });
  assertEquals(called, false);
  assertEquals(result.status, "skipped_no_crop_scope");
});

Deno.test("approved knowledge context includes symptoms, safety and traceable sources", () => {
  const context = buildAgriKnowledgePromptContext([candidate]);
  assertEquals(context.includes("شپشک سفید خرما"), true);
  assertEquals(context.includes("Parlatoria blanchardii"), true);
  assertEquals(context.includes("پایش منظم"), true);
  assertEquals(context.includes("FAO Date Palm Pests"), true);
  assertEquals(context.includes("هیچ دوز سمی توصیه نمی‌شود"), true);
});

Deno.test("retrieval passes explicit crop and variety scope to the database", async () => {
  let args: Record<string, unknown> = {};
  const client: AgriKnowledgeRpcClient = {
    rpc: (_name, received) => {
      args = received;
      return Promise.resolve({ data: [candidate], error: null });
    },
  };
  const result = await retrieveAgriKnowledgeCandidates(client, {
    question: "آفت نخل خرما",
    language: "fa",
    cropCode: "date_palm",
    varietyCode: "barhi",
  });
  assertEquals(result.status, "matched");
  assertEquals(result.candidates.length, 1);
  assertEquals(args.p_crop_code, "date_palm");
  assertEquals(args.p_variety_code, "barhi");
  assertEquals(args.p_region_code, null);
});

Deno.test("high-risk knowledge cannot be treated as auto-answerable", async () => {
  const client: AgriKnowledgeRpcClient = {
    rpc: () => Promise.resolve({
      data: [{ ...candidate, risk_level: "critical", answer_mode: "auto_answer" }],
      error: null,
    }),
  };
  const result = await retrieveAgriKnowledgeCandidates(client, {
    question: "مسمومیت درخت",
    language: "fa",
    cropCode: "date_palm",
  });
  assertEquals(result.status, "unavailable");
  assertEquals(result.candidates.length, 0);
});

Deno.test("retrieval degrades safely when the knowledge RPC is not deployed", async () => {
  const client: AgriKnowledgeRpcClient = {
    rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202", message: "missing RPC" } }),
  };
  const result = await retrieveAgriKnowledgeCandidates(client, {
    question: "آفت نخل",
    language: "fa",
    cropCode: "date_palm",
  });
  assertEquals(result.status, "unavailable");
  assertEquals(result.candidates.length, 0);
});
