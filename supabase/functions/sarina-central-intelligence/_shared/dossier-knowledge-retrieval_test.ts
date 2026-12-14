import { assertEquals } from "jsr:@std/assert";
import {
  retrieveDossierKnowledgeCandidates,
  buildDossierKnowledgePromptContext,
  type DossierKnowledgeRpcClient,
} from "./dossier-knowledge-retrieval.ts";

const candidate = {
  knowledge_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  slug: "core_evidence_contract_fa",
  category: "core",
  title: "قرارداد شواهد پرونده",
  content: "فقط گفته‌های صریح کشاورز را ثبت کن.",
  target_fields: ["farm", "crops"],
  confidence_policy: { explicit_report: "farmer_reported" },
  scenario_examples: [{ farmer_message: "زمینم ۵ هکتار است." }],
  source_note: "SARINA operational design rule.",
  priority: 100,
  evidence_class: "operational_rule",
  version: 1,
  retrieval_score: 100,
};

Deno.test("dossier knowledge retrieval requests bounded, language-aware published rules", async () => {
  let received: Record<string, unknown> = {};
  const client: DossierKnowledgeRpcClient = {
    rpc: (_name, args) => {
      received = args;
      return Promise.resolve({ data: [candidate], error: null });
    },
  };
  const result = await retrieveDossierKnowledgeCandidates(client, {
    query: "کشاورز درباره آب و خاک توضیح داد",
    language: "fa",
  });
  assertEquals(result.status, "matched");
  assertEquals(result.candidates.length, 1);
  assertEquals(received.p_language_code, "fa");
  assertEquals(received.p_limit, 8);
});

Deno.test("dossier knowledge retrieval fails closed without blocking the conversation", async () => {
  const client: DossierKnowledgeRpcClient = {
    rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202", message: "missing RPC" } }),
  };
  const result = await retrieveDossierKnowledgeCandidates(client, { query: "سؤال", language: "fa" });
  assertEquals(result.status, "unavailable");
  assertEquals(result.candidates.length, 0);
});

Deno.test("dossier prompt context stays compact and includes confidence policies", () => {
  const context = buildDossierKnowledgePromptContext([
    candidate,
    { ...candidate, slug: "another_rule", content: "x".repeat(9000) },
  ]);
  assertEquals(context.includes("core_evidence_contract_fa"), true);
  assertEquals(context.includes("Confidence policy"), true);
  assertEquals(context.includes("Scenario example"), true);
  assertEquals(context.length <= 6500, true);
});
