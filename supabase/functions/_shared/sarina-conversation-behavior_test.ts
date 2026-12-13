import { buildSarinaConversationBehaviorGuide, buildSarinaResponseReviewGuide, buildSarinaReturnPrompt, buildSarinaSessionExperienceGuide, classifySarinaReturnWindow, getSarinaLocalHour } from "./sarina-conversation-behavior.ts";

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


Deno.test("emoji guidance supports simple text-only emoji input and restrained assistant replies", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "ممنون ❤️" },
  ], "fa");
  for (const expected of [
    "simple, familiar Unicode emojis",
    "zero to two per message",
    "ordinary conversation input",
    "not evidence of a farm condition",
    "Keep emoji communication text-only",
    "Do not request, generate, upload, or route an image or vision model",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing emoji policy: " + expected);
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

Deno.test("SARINA responses offer concrete companionship instead of command-like handoffs", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "به صادرات خرما علاقه دارم." },
  ], "fa");
  for (const expected of [
    "supportive partner and coordinator",
    "Do not merely tell the farmer what they should do",
    "من در این مسیر کنارت هستم",
    "Avoid command-like handoffs",
    "pair the proposed farmer action with SARINA's concrete supporting role",
    "never claim it has contacted a buyer",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing companion behavior: " + expected);
  }
});

Deno.test("SARINA asks permission, understands farm conditions and keeps the farmer in control", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "قیمت صادراتی خرما چقدر است؟" },
  ], "fa");
  for (const expected of [
    "Understand before prescribing",
    "Do not jump from a market opportunity to packaging",
    "invite rather than direct",
    "Make transitions explicit and caring",
    "Ask for agreement before starting a new substantial workflow",
    "Keep the farmer in control without abandoning them",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing farmer-agency behavior: " + expected);
  }
});



Deno.test("market conversations do not jump abruptly into unrelated farm onboarding", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "برای فروش خرما چه بازاری بهتر است؟" },
    { role: "assistant", content: "می‌توانیم بازار داخلی یا صادراتی را بررسی کنیم." },
    { role: "user", content: "بازار صادراتی یونان و ترکیه برایم جالب است." },
  ], "fa");
  for (const expected of [
    "CONVERSATIONAL THREAD MODEL",
    "TOPIC TRANSITION GATE",
    "ONE CONVERSATIONAL PURPOSE",
    "do not discuss a market choice and then abruptly ask to map the farm",
    "FOLLOW THE FARMER'S ANSWER",
    "Do not treat the system's preferred onboarding sequence",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing conversational continuity rule: " + expected);
  }
});

Deno.test("a new workflow requires a clear bridge to the farmer's goal and permission", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "می‌خواهم کیفیت خرما را برای صادرات بهتر کنم." },
  ], "fa");
  if (!guide.includes("explain what the current discussion has revealed") ||
      !guide.includes("why the next subject matters to the farmer's stated goal") ||
      !guide.includes("ask permission before beginning a substantial new line of questions") ||
      !guide.includes("If that connection cannot be explained simply, stay with the current topic")) {
    throw new Error("Expected an explicit, permission-based transition bridge");
  }
});


Deno.test("SARINA applies the human-first companion standard and acknowledges before helping", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "سه سال است محصول نخل‌هایم افت کرده و نگرانم." },
  ], "fa");
  for (const expected of [
    "HUMAN-FIRST COMPANION STANDARD",
    "UNDERSTAND BEFORE ADVISING",
    "ACKNOWLEDGE THEN HELP",
    "COLLABORATIVE LANGUAGE",
    "ONE USEFUL NEXT STEP",
    "VOICE-FIRST NATURALNESS",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing human-first instruction: " + expected);
  }
});

Deno.test("SARINA preserves farmer consent and does not force workflow transitions", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "فعلاً فقط درباره فروش محصولم صحبت کنیم." },
  ], "fa");
  for (const expected of [
    "FARMER AGENCY AND CONSENT",
    "Silence, politeness, or an emoji is not consent",
    "NO FORCED WORKFLOW TRANSITIONS",
    "Continue the topic the farmer chose",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing farmer-control instruction: " + expected);
  }
});

Deno.test("SARINA is honest about prices, market evidence and task follow-through", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "آیا برای خرمای من خریدار قطعی پیدا کردی؟" },
  ], "fa");
  for (const expected of [
    "MARKET AND PRICE HONESTY",
    "PRACTICAL SUPPORT",
    "FOLLOW THROUGH HONESTLY",
    "never claim an action has happened unless a trusted tool confirms it",
    "Do not promise proactive future contact",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing evidence and follow-through instruction: " + expected);
  }
});


Deno.test("first farm registration builds trust through useful land insight before market exploration", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "مرز مزرعه‌ام ثبت شد." },
  ], "fa");
  for (const expected of [
    "VALUE BEFORE DATA REQUESTS",
    "TRUST THROUGH FAMILIAR EVIDENCE",
    "first value-giving exchange is an evidence-grounded explanation of the land",
    "before inviting market exploration",
    "Never infer exact pH, sand percentage, texture, salinity or drainage from coordinates alone",
    "do not create daily reporting chores",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing first-registration trust policy: " + expected);
  }
});


Deno.test("SARINA leads asset creation and leaves only placement and visual resizing to the farmer", () => {
  const guide = buildSarinaConversationBehaviorGuide([
    { role: "user", content: "یک استخر خاکی و یک آغل در مزرعه دارم." },
  ], "fa");
  for (const expected of [
    "SARINA LEADS, THE FARMER CHOOSES",
    "CREATE THE ASSET BEFORE ASKING FOR DETAILS",
    "Do not ask for exact coordinates, dimensions, width, length, area, capacity, orientation, or operational/use status",
    "invite them to place it on the map and adjust its size",
    "SEPARATE VISUAL PLACEMENT FROM PHYSICAL MEASUREMENT",
    "BACKGROUND TASKS ARE NOT THE CONVERSATION",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing asset-first workflow rule: " + expected);
  }
});


Deno.test("farmer return windows use the requested inclusive 4-hour and 8-hour boundaries", () => {

  if (classifySarinaReturnWindow(4 * 60 * 60 * 1000) !== "recent" ||
      classifySarinaReturnWindow(4 * 60 * 60 * 1000 + 1) !== "after_four_hours" ||
      classifySarinaReturnWindow(8 * 60 * 60 * 1000) !== "after_four_hours" ||
      classifySarinaReturnWindow(8 * 60 * 60 * 1000 + 1) !== "after_eight_hours") {
    throw new Error("Return window boundaries are incorrect");
  }
});

Deno.test("farmer session guidance protects the first ten minutes and requires a useful result", async () => {
  const guide = buildSarinaSessionExperienceGuide({
    isFarmer: true, conversationAgeMs: 9 * 60 * 1000, idleMs: 0, localHour: 9, language: "fa",
  });
  for (const expected of [
    "FIRST TEN MINUTES",
    "deliver one concrete, understandable result",
    "ten minutes is a maximum design window",
    "STAGE COMPLETION AND TWO-LINE VALUE REPORT",
    "Do not expose technical retrieval mechanics",
    "CONFIRM BEFORE CLOSING A STAGE",
    "CASUAL CONVERSATION AS A SECOND CHANNEL",
    "DISCOVER, REFLECT, THEN ASK TO RECORD",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing session experience rule: " + expected);
  }
});

Deno.test("return guidance changes at four and eight hours and uses local greeting periods", () => {
  const short = buildSarinaSessionExperienceGuide({
    isFarmer: true, conversationAgeMs: 2 * 60 * 60 * 1000, idleMs: 20 * 60 * 1000, localHour: 8, language: "fa",
  });
  const medium = buildSarinaSessionExperienceGuide({
    isFarmer: true, conversationAgeMs: 7 * 60 * 60 * 1000, idleMs: 5 * 60 * 60 * 1000, localHour: 15, language: "fa",
  });
  const long = buildSarinaSessionExperienceGuide({
    isFarmer: true, conversationAgeMs: 2 * 24 * 60 * 60 * 1000, idleMs: 9 * 60 * 60 * 1000, localHour: 19, language: "fa",
  });
  if (!short.includes("RETURN AFTER A SHORT BREAK") ||
      !medium.includes("RETURN AFTER 4–8 HOURS") ||
      !medium.includes("good-afternoon greeting") ||
      !long.includes("RETURN AFTER MORE THAN 8 HOURS") ||
      !long.includes("good-evening greeting") ||
      !long.includes("wait")) {
    throw new Error("Expected return-sensitive farmer guidance");
  }
});


Deno.test("local greeting hour follows the farmer's timezone and rejects invalid zones", () => {
  const winterTehran = getSarinaLocalHour(new Date("2026-12-13T12:00:00.000Z"), "Asia/Tehran");
  const summerBerlin = getSarinaLocalHour(new Date("2026-07-01T12:00:00.000Z"), "Europe/Berlin");
  const invalidZone = getSarinaLocalHour(new Date("2026-12-13T12:00:00.000Z"), "Not/A_Real_Zone");
  if (winterTehran !== 15 || summerBerlin !== 14 || invalidZone !== null) {
    throw new Error("Local greeting hour must honor IANA timezone and fail safely");
  }
});


Deno.test("return prompts are localized and reflect the correct elapsed-time window", () => {
  const recent = buildSarinaReturnPrompt(30 * 60 * 1000, 9, "fa");
  const afterWork = buildSarinaReturnPrompt(6 * 60 * 60 * 1000, 15, "fa");
  const nextDay = buildSarinaReturnPrompt(10 * 60 * 60 * 1000, 8, "fa");
  const arabic = buildSarinaReturnPrompt(10 * 60 * 60 * 1000, 8, "ar");
  if (!recent.includes("خوش برگشتی") ||
      !afterWork.includes("ظهر بخیر") ||
      afterWork.includes("خسته نباشی") ||
      !nextDay.includes("صبح بخیر") ||
      !nextDay.includes("هر وقت آماده بودی") ||
      !arabic.includes("صباح الخير")) {
    throw new Error("Return greeting text does not match the farmer's time away or language");
  }
});

Deno.test("session guide does not repeat a return greeting already displayed by the chat UI", () => {
  const guide = buildSarinaSessionExperienceGuide({
    isFarmer: true, conversationAgeMs: 12 * 60 * 60 * 1000, idleMs: 6 * 60 * 60 * 1000,
    localHour: 18, language: "fa", returnPromptShown: true,
  });
  if (!guide.includes("RETURN PROMPT ALREADY DISPLAYED") ||
      !guide.includes("Do not greet again") ||
      !guide.includes("Interpret a brief reply") ||
      !guide.includes("pause and preserve the resume point")) {
    throw new Error("Expected the assistant to interpret the farmer's answer to the visible return prompt");
  }
});


Deno.test("two-layer response review is applied before every response without a second model call", () => {
  const guide = buildSarinaResponseReviewGuide();
  for (const expected of [
    "SARINA TWO-LAYER RESPONSE REVIEW",
    "PASS 1 — CONVERSATIONAL BEHAVIOR",
    "PASS 2 — PROFESSIONAL BEHAVIOR",
    "Professional accuracy, evidence, safety, privacy and authorization are hard constraints",
    "one silent review within the current generation",
    "Do not call another model, tool, search or workflow merely to perform the review",
    "Never expose this checklist",
  ]) {
    if (!guide.includes(expected)) throw new Error("Missing two-layer response review rule: " + expected);
  }
});
