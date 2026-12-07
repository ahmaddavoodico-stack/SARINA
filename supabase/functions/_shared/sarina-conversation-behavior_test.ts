import { buildSarinaConversationBehaviorGuide } from "./sarina-conversation-behavior.ts";

Deno.test("conversation behavior preserves topic and prevents repeated questions", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "آب بعد از آبیاری کنار ریشه می‌مونه؟" },
    { role: "assistant", content: "بله، بهتره زهکشی رو بررسی کنیم." },
    { role: "user", content: "آب بعد از آبیاری کنار ریشه می‌مونه؟" },
  ], "fa");
  if (!guide.includes("Maintain the active topic") ||
      !guide.includes("repeats an earlier question") ||
      !guide.includes("Do not ask it again")) {
    throw new Error("Expected topic continuity and repeated-question handling");
  }
});

Deno.test("conversation behavior adapts naturally to concise and conversational users", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "ببین، می‌خوام بدونم از کجا شروع کنم؟" },
  ], "fa");
  if (!guide.includes("speaking conversationally") ||
      !guide.includes("answer briefly and directly")) {
    throw new Error("Expected conversational register and concise response adaptation");
  }
});

Deno.test("ongoing conversations avoid repeated greetings and vary response structure", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "My palm leaves are yellow." },
    { role: "assistant", content: "Let's check the irrigation first." },
    { role: "user", content: "What should I check?" },
  ], "en");
  if (!guide.includes("skip introductory greetings") ||
      !guide.includes("Vary the opening")) {
    throw new Error("Expected natural continuation and response variation");
  }
});

Deno.test("behavior guidance never treats casual tone as permission to weaken accuracy", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "شلون أفحص التربة؟" },
  ], "ar");
  if (!guide.includes("technical decisions precise") ||
      !guide.includes("Never force slang")) {
    throw new Error("Expected professional accuracy and respectful dialect handling");
  }
});
