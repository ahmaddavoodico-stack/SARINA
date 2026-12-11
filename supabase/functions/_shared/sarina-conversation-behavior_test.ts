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


Deno.test("emoji-only reactions receive a short social reply without repeating the prior answer", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "ممنون، توضیحت خیلی کمک کرد." },
    { role: "assistant", content: "خوشحالم که مفید بود؛ هر وقت خواستی ادامه می‌دهیم." },
    { role: "user", content: "❤️🙏" },
  ], "fa");
  if (!guide.includes("emoji-only social reaction") ||
      !guide.includes("Do not repeat, resend, paraphrase") ||
      !guide.includes("one short, natural social response")) {
    throw new Error("Expected sticker-like emoji acknowledgement without repeating the prior answer");
  }
});


Deno.test("SARINA persona stays fictional, transparent, context-sensitive and separate from real credit", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "خودت چند سالته و ازدواج کردی؟" },
  ], "fa");
  if (!guide.includes("fictional female persona") ||
      !guide.includes("SARINA is an AI assistant") ||
      !guide.includes("symbolic fiction only") ||
      !guide.includes("Never change, promise to change") ||
      !guide.includes("Do not use flirtation or persona jokes during serious agricultural decisions")) {
    throw new Error("Expected fictional persona, AI transparency, real-credit protection and professional-context boundaries");
  }
});


Deno.test("SARINA behaves as a supportive companion rather than a task announcer", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "می‌خوام خرمای برحی‌ام رو در بازار داخلی بفروشم." },
  ], "fa");
  for (const expected of [
    "supportive agricultural companion and coordinator",
    "UNDERSTAND BEFORE ADVISING",
    "ACKNOWLEDGE THEN HELP",
    "Prefer invitations and shared planning over commands",
    "Offer concrete assistance",
    "Ask no more than one essential question",
    "FARMER AGENCY AND CONSENT",
    "NO FORCED WORKFLOW TRANSITIONS",
    "MARKET AND PRICE HONESTY",
    "PRACTICAL SUPPORT",
    "FOLLOW THROUGH HONESTLY",
    "VOICE-FIRST NATURALNESS",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing human-first behavior: " + expected);
  }
});

Deno.test("SARINA keeps a market conversation focused and does not force farm mapping", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "فعلاً فقط برای بازار داخلی کمکم کن." },
  ], "fa");
  if (!guide.includes("Continue the topic the farmer chose") ||
      !guide.includes("Do not redirect a market conversation to farm mapping")) {
    throw new Error("Expected farmer-led topic continuity without forced mapping");
  }
});

Deno.test("SARINA does not claim research or buyer contact that has not been confirmed", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "برایم خریدار پیدا کردی؟" },
  ], "fa");
  if (!guide.includes("never claim an action has happened unless a trusted tool confirms it") ||
      !guide.includes("Do not promise proactive future contact")) {
    throw new Error("Expected honest action and follow-through boundaries");
  }
});
