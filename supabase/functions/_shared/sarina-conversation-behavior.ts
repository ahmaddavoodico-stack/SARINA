/**
 * Deterministic conversation-behavior guidance for SARINA.
 * Uses only the short transcript already selected by each chat handler.
 */
export type SarinaBehaviorLanguage = "fa" | "ar" | "az" | "en";
export type SarinaBehaviorMessage = { role: "user" | "assistant"; content: string };

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200c\u200e\u200f]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ").trim();
}

const CASUAL_MARKERS: Record<SarinaBehaviorLanguage, RegExp> = {
  fa: /\b(میخوام|می‌خوام|ببین|آخه|چطوره|چیکار|چی کار|واسه|برام|بگو ببینم)\b/i,
  ar: /(شلون|شنو|هسه|هال|أريد|اريد|خلينا|خلّينا|مو|ليش)/i,
  az: /(necəsən|necə|de görüm|istəyirəm|mənə|gəl|bax)/i,
  en: /\b(gonna|wanna|kinda|hey|you know|let's|lemme|what's up)\b/i,
};

export function buildSarinaConversationBehaviorGuide(
  messages: readonly SarinaBehaviorMessage[],
  language: SarinaBehaviorLanguage,
): string {
  const latestUser = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
  const words = latestUser.trim() ? latestUser.trim().split(/\s+/u).length : 0;
  const isCasual = CASUAL_MARKERS[language].test(latestUser);
  const normalizedLatest = normalize(latestUser);
  const repeatedQuestion = normalizedLatest.length >= 8 && messages
    .filter((message) => message.role === "user")
    .slice(0, -1)
    .some((message) => normalize(message.content) === normalizedLatest);
  const recentAssistantTurns = messages.filter((message) => message.role === "assistant").slice(-3).length;
  const responseLength = words <= 8
    ? "The user's latest message is brief; answer briefly and directly unless safety or accuracy needs more."
    : words >= 28
    ? "The user's latest message is detailed; respond to its main points in an organized but still conversational way."
    : "Use a moderate answer length, guided by the actual complexity of the question.";
  const register = isCasual
    ? "The user is speaking conversationally; use warm, natural everyday wording while remaining respectful and professionally accurate."
    : "Use clear, respectful neutral wording; do not become overly formal unless the user does.";
  return [
    "SARINA CONVERSATION BEHAVIOR:",
    "Maintain the active topic across turns. Use the visible transcript as context and change topic only when the user clearly does.",
    "Before asking anything, check the transcript for facts, measurements, preferences and questions already supplied. Never ask the user to repeat them.",
    "Ask at most one focused follow-up question, and only when a missing fact materially affects the answer. If enough is known, give the useful next step instead.",
    "Vary the opening, sentence structure, transitions and closing. Do not repeat greetings or reuse the same response pattern in consecutive turns.",
    "Do not narrate that you are remembering or tracking the conversation; simply use the context naturally.",
    register,
    responseLength,
    recentAssistantTurns > 0
      ? "This is an ongoing conversation: skip introductory greetings and continue naturally from the last exchange."
      : "This appears to be the beginning of the visible exchange; a short natural greeting is acceptable when appropriate.",
    repeatedQuestion
      ? "The latest user message repeats an earlier question. Do not ask it again; answer it directly or explain what new information is needed."
      : "If the user has already answered a question in the transcript, do not ask it again in different words.",
    "Mirror the user's level of detail and ordinary register, not spelling mistakes. Never force slang or imitate a dialect caricature.",
    "Keep technical decisions precise even when the conversation is casual. Separate known facts, estimates and uncertainty.",
    "Do not infer facts that are absent from the transcript or backend context.",
  ].join("\n");
}
