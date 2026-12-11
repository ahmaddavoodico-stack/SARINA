import {
  buildKnowledgeGapContext,
  redactKnowledgeGapText,
  recordKnowledgeGap,
} from "./knowledge-gap-inbox.ts";

Deno.test("knowledge gap text redacts direct identifiers and bounds length", () => {
  const result = redactKnowledgeGapText("لطفاً به a.person@example.com یا +989121234567 پیام بده https://example.com و مزرعه را بررسی کن.");
  if (result.includes("a.person@example.com") || result.includes("+989121234567") || result.includes("https://example.com")) {
    throw new Error("direct identifiers were not redacted");
  }
  if (redactKnowledgeGapText("x".repeat(20), 8).length !== 8) {
    throw new Error("knowledge gap text exceeded its bound");
  }
});

Deno.test("knowledge gap context keeps only recent turns and redacts identifiers", () => {
  const result = buildKnowledgeGapContext([
    { role: "user", content: "مورد قدیمی که باید حذف شود" },
    { role: "assistant", content: "پاسخ اول" },
    { role: "user", content: "سؤال دوم" },
    { role: "assistant", content: "پاسخ دوم" },
    { role: "user", content: "این سؤال درباره خرماست؛ ایمیل me@example.com" },
  ]);
  if (result.includes("مورد قدیمی") || result.includes("me@example.com") || !result.includes("خرما")) {
    throw new Error("context excerpt was not correctly bounded and redacted");
  }
});

Deno.test("knowledge gap recorder calls only the private service RPC with redacted content", async () => {
  const captured: { value?: Record<string, unknown> } = {};
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name !== "sarina_record_knowledge_gap") throw new Error("unexpected RPC");
      captured.value = args;
      return { data: "00000000-0000-4000-8000-000000000001", error: null };
    },
  };
  const ok = await recordKnowledgeGap(client, {
    requestId: "00000000-0000-4000-8000-000000000002",
    userId: "00000000-0000-4000-8000-000000000003",
    conversationId: "00000000-0000-4000-8000-000000000004",
    userRole: "farmer",
    languageCode: "fa",
    question: "قیمت امروز؟ تماس +989121234567",
    contextExcerpt: "بحث بازار",
    category: "needs_current_research",
    reason: "نیازمند داده به‌روز",
    researchBrief: "قیمت امروز خرما",
    interimAnswer: "بعداً پاسخ می‌دهم",
  });
  if (!ok || !captured.value) throw new Error("knowledge gap was not recorded");
  if (String(captured.value.p_question_text_redacted).includes("+989121234567")) {
    throw new Error("question PII reached the private inbox");
  }
});
