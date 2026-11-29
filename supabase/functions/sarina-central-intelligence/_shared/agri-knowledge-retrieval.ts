export type AgriKnowledgeLanguage = "fa" | "en" | "ar";
export type AgriKnowledgeCandidate = {
  entry_id: string;
  version_id: string;
  topic_slug: string;
  entry_type: string;
  crop_code: string | null;
  variety_code: string | null;
  region_code: string | null;
  risk_level: "low" | "medium" | "high" | "critical";
  answer_mode: "auto_answer" | "answer_with_caution" | "must_escalate";
  language_code: AgriKnowledgeLanguage;
  confidence: number;
  evidence_grade: "A" | "B" | "C" | "D" | "unknown";
  retrieval_score: number;
};
export type AgriKnowledgeResult = {
  status: "matched" | "no_match" | "unavailable" | "skipped_no_crop_scope";
  crop_code: string | null;
  variety_code: string | null;
  candidates: AgriKnowledgeCandidate[];
};
export type AgriKnowledgeRpcClient = {
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCandidate(value: unknown): value is AgriKnowledgeCandidate {
  if (!isRecord(value)) return false;
  const risk = value.risk_level;
  const mode = value.answer_mode;
  const language = value.language_code;
  const highRisk = risk === "high" || risk === "critical";
  return typeof value.entry_id === "string" && UUID.test(value.entry_id) &&
    typeof value.version_id === "string" && UUID.test(value.version_id) &&
    typeof value.topic_slug === "string" &&
    typeof value.entry_type === "string" &&
    (value.crop_code === null || typeof value.crop_code === "string") &&
    (value.variety_code === null || typeof value.variety_code === "string") &&
    (value.region_code === null || typeof value.region_code === "string") &&
    (language === "fa" || language === "en" || language === "ar") &&
    (risk === "low" || risk === "medium" || risk === "high" || risk === "critical") &&
    (mode === "auto_answer" || mode === "answer_with_caution" || mode === "must_escalate") &&
    (!highRisk || mode === "must_escalate") &&
    typeof value.confidence === "number" && Number.isFinite(value.confidence) &&
    value.confidence >= 0 && value.confidence <= 1 &&
    (value.evidence_grade === "A" || value.evidence_grade === "B" ||
      value.evidence_grade === "C" || value.evidence_grade === "D" || value.evidence_grade === "unknown") &&
    typeof value.retrieval_score === "number" && Number.isFinite(value.retrieval_score) &&
    value.retrieval_score >= 0;
}

/** Only map structured crop/variety labels that are explicitly recognizable; never guess a scope. */
export function inferAgriKnowledgeScope(rows: unknown): { cropCode: string | null; varietyCode: string | null } {
  if (!Array.isArray(rows)) return { cropCode: null, varietyCode: null };
  const labels: string[] = [];
  const visit = (value: unknown, depth = 0): void => {
    if (depth > 5) return;
    if (Array.isArray(value)) {
      value.slice(0, 40).forEach((item) => visit(item, depth + 1));
      return;
    }
    if (!isRecord(value)) return;
    for (const [key, item] of Object.entries(value)) {
      const scopeKey = /(crop|variety|species|plant|tree|cultivar|label)/i.test(key);
      if (scopeKey && typeof item === "string") labels.push(item);
      else if (isRecord(item) || Array.isArray(item)) visit(item, depth + 1);
    }
  };
  rows.slice(0, 40).forEach((row) => visit(row));
  const normalized = labels.join(" ").toLowerCase();
  const isDatePalm = /date[_\s-]*palm|phoenix[_\s-]*dactylifera|dactylifera|palm|خرما|نخل/.test(normalized);
  if (!isDatePalm) return { cropCode: null, varietyCode: null };

  const varietyCode = /\bbarhi\b|\bbarhee\b|برحی|بارحی/.test(normalized) ? "barhi" : null;
  return { cropCode: "date_palm", varietyCode };
}

export async function retrieveAgriKnowledgeCandidates(
  client: AgriKnowledgeRpcClient,
  input: {
    question: string;
    language: AgriKnowledgeLanguage;
    cropCode: string | null;
    varietyCode?: string | null;
    regionCode?: string | null;
  },
): Promise<AgriKnowledgeResult> {
  const query = input.question.trim().slice(0, 1000);
  if (!input.cropCode) {
    return { status: "skipped_no_crop_scope", crop_code: null, variety_code: null, candidates: [] };
  }
  if (query.length < 2) {
    return { status: "no_match", crop_code: input.cropCode, variety_code: input.varietyCode ?? null, candidates: [] };
  }

  try {
    const { data, error } = await client.rpc("search_sarina_agri_knowledge", {
      p_query: query,
      p_language_code: input.language,
      p_crop_code: input.cropCode,
      p_variety_code: input.varietyCode ?? null,
      p_region_code: input.regionCode ?? null,
      p_topic_slug: null,
      p_limit: 5,
    });
    if (error || !Array.isArray(data)) {
      return { status: "unavailable", crop_code: input.cropCode, variety_code: input.varietyCode ?? null, candidates: [] };
    }
    const candidates = data.filter(isCandidate);
    if (data.length > 0 && candidates.length === 0) {
      return { status: "unavailable", crop_code: input.cropCode, variety_code: input.varietyCode ?? null, candidates: [] };
    }
    return {
      status: candidates.length > 0 ? "matched" : "no_match",
      crop_code: input.cropCode,
      variety_code: input.varietyCode ?? null,
      candidates,
    };
  } catch {
    return { status: "unavailable", crop_code: input.cropCode, variety_code: input.varietyCode ?? null, candidates: [] };
  }
}
