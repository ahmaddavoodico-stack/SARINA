export type DossierKnowledgeLanguage = "fa" | "en" | "ar";
export type DossierKnowledgeCandidate = {
  knowledge_id: string;
  slug: string;
  category: string;
  title: string;
  content: string;
  target_fields: string[];
  confidence_policy: Record<string, unknown>;
  scenario_examples: unknown[];
  source_note: string | null;
  priority: number;
  evidence_class: string;
  version: number;
  retrieval_score: number;
};
export type DossierKnowledgeResult = {
  status: "matched" | "no_match" | "unavailable";
  candidates: DossierKnowledgeCandidate[];
};
export type DossierKnowledgeRpcClient = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{
    data: unknown;
    error: { message?: string; code?: string } | null;
  }>;
};
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isCandidate(value: unknown): value is DossierKnowledgeCandidate {
  return isRecord(value) &&
    typeof value.knowledge_id === "string" &&
    typeof value.slug === "string" &&
    typeof value.category === "string" &&
    typeof value.title === "string" &&
    typeof value.content === "string" &&
    Array.isArray(value.target_fields) &&
    value.target_fields.every((field) => typeof field === "string") &&
    isRecord(value.confidence_policy) &&
    Array.isArray(value.scenario_examples) &&
    (value.source_note === null || typeof value.source_note === "string") &&
    typeof value.priority === "number" &&
    typeof value.evidence_class === "string" &&
    typeof value.version === "number" &&
    typeof value.retrieval_score === "number";
}
/** Retrieve only owner-curated, published dossier rules; no farmer data is written to the knowledge bank. */
export async function retrieveDossierKnowledgeCandidates(
  client: DossierKnowledgeRpcClient,
  input: { query: string; language: DossierKnowledgeLanguage },
): Promise<DossierKnowledgeResult> {
  const query = input.query.trim().slice(0, 3000);
  try {
    const { data, error } = await client.rpc("search_sarina_dossier_knowledge", {
      p_query: query,
      p_language_code: input.language,
      p_limit: 8,
    });
    if (error || !Array.isArray(data)) return { status: "unavailable", candidates: [] };
    const candidates = data.filter(isCandidate);
    if (data.length > 0 && candidates.length === 0) return { status: "unavailable", candidates: [] };
    return { status: candidates.length ? "matched" : "no_match", candidates };
  } catch {
    return { status: "unavailable", candidates: [] };
  }
}
/** Keep prompt context compact and expose metadata so the model can preserve provenance. */
export function buildDossierKnowledgePromptContext(candidates: DossierKnowledgeCandidate[]): string {
  return candidates.slice(0, 8).map((candidate) => [
    "[" + candidate.slug + " | category=" + candidate.category + " | priority=" + candidate.priority + " | version=" + candidate.version + "]",
    candidate.title,
    candidate.content.slice(0, 1300),
    "Target fields: " + candidate.target_fields.join(", "),
    "Confidence policy: " + JSON.stringify(candidate.confidence_policy),
    "Scenario example: " + JSON.stringify(candidate.scenario_examples.slice(0, 1)).slice(0, 1100),
    "Source note: " + (candidate.source_note ?? "No additional source note."),
  ].join("\n")).join("\n\n").slice(0, 6500);
}
