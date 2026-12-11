export type KnowledgeGapCategory =
  | "missing_knowledge"
  | "needs_current_research"
  | "needs_calculation"
  | "needs_specialist"
  | "insufficient_context"
  | "technical_capability";

export type KnowledgeGapRpcClient = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{
    data: unknown;
    error: { message?: string; code?: string } | null;
  }>;
};

const CATEGORIES = new Set<KnowledgeGapCategory>([
  "missing_knowledge",
  "needs_current_research",
  "needs_calculation",
  "needs_specialist",
  "insufficient_context",
  "technical_capability",
]);

/** Redact common direct identifiers before a question or context excerpt enters the owner inbox. */
export function redactKnowledgeGapText(value: string, maxLength = 1200): string {
  return value
    .normalize("NFKC")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/giu, "[ایمیل حذف شد]")
    .replace(/\bhttps?:\/\/\S+/giu, "[پیوند حذف شد]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/giu, "[شناسه حذف شد]")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/gu, "[شماره تماس حذف شد]")
    .replace(/[\u200e\u200f]/g, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, maxLength);
}

export function buildKnowledgeGapContext(
  messages: readonly { role: "user" | "assistant"; content: string }[],
): string {
  return messages.slice(-4).map((message) => {
    const role = message.role === "user" ? "کاربر" : "سارینا";
    return role + ": " + redactKnowledgeGapText(message.content, 600);
  }).join("\n").slice(0, 2400);
}

export async function recordKnowledgeGap(
  client: KnowledgeGapRpcClient,
  input: {
    requestId: string;
    userId: string;
    conversationId: string;
    userRole: string;
    languageCode: string;
    question: string;
    contextExcerpt: string;
    category: KnowledgeGapCategory;
    reason: string;
    researchBrief?: string | null;
    interimAnswer: string;
  },
): Promise<boolean> {
  if (!CATEGORIES.has(input.category)) return false;
  const question = redactKnowledgeGapText(input.question, 1200);
  const reason = redactKnowledgeGapText(input.reason, 500);
  if (question.length < 2 || reason.length < 2) return false;
  try {
    const { error } = await client.rpc("sarina_record_knowledge_gap", {
      p_request_id: input.requestId,
      p_user_id: input.userId,
      p_conversation_id: input.conversationId,
      p_user_role: input.userRole,
      p_language_code: input.languageCode,
      p_question_text_redacted: question,
      p_context_excerpt_redacted: redactKnowledgeGapText(input.contextExcerpt, 2400),
      p_gap_category: input.category,
      p_reason: reason,
      p_research_brief: input.researchBrief ? redactKnowledgeGapText(input.researchBrief, 800) : null,
      p_interim_answer: redactKnowledgeGapText(input.interimAnswer, 1200),
    });
    return !error;
  } catch {
    return false;
  }
}
