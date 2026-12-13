
Deno.test("Astra routing is restricted to the active Sabz Nasehi farmer context", () => {
  const targetFarm = "08872307-d7c5-448b-861e-ccbf85c17faf";
  if (!shouldUseAstraForConversation(["farmer"], targetFarm)) {
    throw new Error("the designated farmer farm should use Astra for text and image requests");
  }
  if (shouldUseAstraForConversation(["expert"], targetFarm)) {
    throw new Error("specialist conversations must not be routed to the farmer's Astra provider");
  }
  if (shouldUseAstraForConversation(["farmer"], "11111111-1111-4111-8111-111111111111")) {
    throw new Error("other farmer farms must retain their existing provider route");
  }
});

import {
  formatMarketResearchReport,
  sanitizeSpeechMessages,
  hasAffirmativeSalesIntent,
  isSocialAcknowledgementMessage,
  validatePublicConversation,
  isIsoDate,
  isStoreOfferReady,
  sanitizeProductivityProposal,
  sanitizeStoreOfferProposal,
  buildCompactProviderRetry,
  shouldUseAstraForConversation,
  MAX_OUTPUT_TOKENS,
} from "./public-conversation.ts";

Deno.test("public conversation accepts Unicode emoji-only and mixed text messages", () => {
  const emojiOnly = validatePublicConversation([
    { role: "user", content: "❤️🙏" },
  ]);
  const mixed = validatePublicConversation([
    { role: "assistant", content: "خوشحالم که مفید بود 🌱" },
    { role: "user", content: "آبیاری رو کمتر کنم؟ 💧" },
  ]);
  const whitespaceOnly = validatePublicConversation([
    { role: "user", content: "   " },
  ]);
  if (!emojiOnly || !mixed || whitespaceOnly) {
    throw new Error("Unicode emoji text must pass ordinary conversation validation without accepting blank messages");
  }
});

Deno.test("speech summaries are short, limited, and never required for text delivery", () => {
  const supplied = sanitizeSpeechMessages([
    "نتیجه اصلی بازار مشخص شد.",
    "قیمت عمده هنوز با منبع معتبر تأیید نشده است.",
    "قدم بعدی بررسی بسته‌بندی است.",
    "این پیام چهارم نباید وارد صف شود.",
  ], "پاسخ کامل متنی");
  if (supplied.length !== 3 || supplied.some((item) => item.length > 220)) {
    throw new Error("speech queue must contain at most three short messages");
  }
  const fallback = sanitizeSpeechMessages(null, "پاسخ کوتاه. قدم بعدی را بررسی می‌کنیم.");
  if (fallback.length === 0 || fallback.length > 2) {
    throw new Error("a safe short speech fallback should be available without changing the text answer");
  }
});

Deno.test("workflow date validation rejects impossible calendar dates", () => {
  if (!isIsoDate("2026-12-07")) throw new Error("valid date was rejected");
  if (isIsoDate("2026-02-31")) throw new Error("impossible date was accepted");
  if (isIsoDate("07-12-2026")) throw new Error("non-ISO date was accepted");
});

Deno.test("productivity extraction accepts only known metrics, units and sample bases", () => {
  const result = sanitizeProductivityProposal({
    measurements: [
      {
        metric_code: "yield_per_tree",
        value: 42,
        unit_code: "kg/tree",
        basis: "sample_trees",
        sample_size: 5,
        sampling_method: "five representative trees",
      },
      {
        metric_code: "unknown_metric",
        value: 100,
        unit_code: "kg",
        basis: "farm",
      },
      {
        metric_code: "yield_per_tree",
        value: 30,
        unit_code: "kg/tree",
        basis: "sample_trees",
        sample_size: 0,
        sampling_method: "sample",
      },
    ],
    observations: [
      { factor_code: "soil_ph", value: 7.2, unit_code: "pH" },
      { factor_code: "unapproved_factor", value: 1, unit_code: "unit" },
    ],
  }, new Set(["yield_per_tree"]), new Map([["yield_per_tree", "kg/tree"]]));

  if (result.measurements.length !== 1) throw new Error("invalid productivity measurements were not filtered");
  if (result.observations.length !== 1) throw new Error("unapproved context observations were not filtered");
});

Deno.test("store offer proposal requires a valid farm crop cycle and active category", () => {
  const cropCycleId = "08872307-d7c5-448b-861e-ccbf85c17faf";
  const valid = sanitizeStoreOfferProposal({
    crop_cycle_id: cropCycleId,
    product_name: "خرمای برحی",
    category_code: "dates",
    unit_label: "kg",
    minimum_order_qty: 10,
    availability_state: "pre_harvest",
    expected_quantity: 1200,
    expected_ready_date: "2027-08-15",
    quality_claims: null,
    packaging_capabilities: [],
  }, new Set(["dates"]), new Set([cropCycleId]));
  if (!isStoreOfferReady(valid)) throw new Error("complete valid offer was rejected");
  if (valid.expected_quantity !== 1200) throw new Error("farmer estimate was lost");

  const invalid = sanitizeStoreOfferProposal({
    crop_cycle_id: cropCycleId,
    product_name: "خرمای برحی",
    category_code: "not-an-active-category",
    unit_label: "kg",
    minimum_order_qty: 10,
    availability_state: "pre_harvest",
  }, new Set(["dates"]), new Set([cropCycleId]));
  if (isStoreOfferReady(invalid)) throw new Error("unknown category was accepted");
});

Deno.test("store offer sanitizer rejects crop cycles outside the selected farm", () => {
  const result = sanitizeStoreOfferProposal({
    crop_cycle_id: "08872307-d7c5-448b-861e-ccbf85c17faf",
    product_name: "خرمای برحی",
    category_code: "dates",
    unit_label: "kg",
    minimum_order_qty: 10,
    availability_state: "pre_harvest",
  }, new Set(["dates"]), new Set());
  if (result.crop_cycle_id !== null || isStoreOfferReady(result)) {
    throw new Error("crop cycle outside selected farm was accepted");
  }
});


Deno.test("explicit yes after a sales or export question is retained as consent", () => {
  const messages = [
    { role: "assistant" as const, content: "آیا می‌خواهی برای بازار داخلی یا صادرات محصولت برنامه‌ریزی کنیم؟" },
    { role: "user" as const, content: "بله میخواهم" },
    { role: "assistant" as const, content: "درخواست را بررسی می‌کنم." },
    { role: "user" as const, content: "متشکرم هر زمان آماده شد اطلاع بده" },
  ];
  if (!hasAffirmativeSalesIntent(messages)) throw new Error("explicit market-planning consent was not detected");
});

Deno.test("short gratitude and notify-me messages are treated as social acknowledgements", () => {
  if (!isSocialAcknowledgementMessage("متشکرم هر زمان آماده شد اطلاع بده")) {
    throw new Error("gratitude plus a notification request was not recognized");
  }
  if (!isSocialAcknowledgementMessage("ممنون")) throw new Error("simple thanks was not recognized");
  if (isSocialAcknowledgementMessage("متشکرم قیمت خرما در عراق چقدر است؟")) {
    throw new Error("a substantive question was misclassified as a social acknowledgement");
  }
});

Deno.test("farmer market report returns a concise voice-safe summary and keeps sources private", () => {
  const output = formatMarketResearchReport({
    summary: "بازار این محصول در چند کشور بررسی شد.",
    findings: [
      "خرده‌فروشی | هند — فروشگاه نمونه: ₹150 به‌ازای هر کیلو، قیمت مشاهده‌شده در ژوئن ۲۰۲۶.",
      "عمده‌فروشی | قیمت عمده‌فروشی قابل اتکا در منابع بررسی‌شده پیدا نشد؛ قیمت‌های فروشگاهی، خرده‌فروشی هستند و قیمت عمده نیستند.",
      "کشورهای واردکننده | هند، امارات و آلمان بر اساس داده تجارت خرما.",
      "نکته بازار | کد آماری مورد استفاده همه انواع خرما را پوشش می‌دهد.",
    ],
    recommendations: ["این پیشنهاد نباید به گزارش کشاورز اختصاصی تبدیل شود."],
    sources: [{ title: "منبع داخلی", publisher: "ناشر", accessed_at: "2026-12-10", url: "https://example.com/source" }],
  }, "خرمای برحی");
  if (!output.includes("₹150") || !output.includes("قیمت فروشگاهی")) {
    throw new Error("the concise retail example was not presented");
  }
  if (!output.includes("قیمت عمده:") || !output.includes("پیدا نشد")) {
    throw new Error("missing wholesale price was not clearly disclosed");
  }
  if (!output.includes("هند، امارات و آلمان")) {
    throw new Error("importing countries were not presented");
  }
  if (output.length > 1050 || output.includes("example.com") || output.includes("منبع داخلی") || output.includes("پیشنهاد نباید")) {
    throw new Error("the farmer-facing voice summary is too long or leaks internal sources/recommendations");
  }
});


Deno.test("provider retry compacts optional context while preserving the latest farmer message", () => {
  const system = "A".repeat(30_000) + "FINAL_JSON_SCHEMA";
  const messages = [
    { role: "user" as const, content: "سؤال قدیمی " + "x".repeat(1_000) },
    { role: "assistant" as const, content: "پاسخ قدیمی " + "y".repeat(1_000) },
    { role: "user" as const, content: "آخرین سؤال کشاورز" },
  ];
  const compact = buildCompactProviderRetry(system, messages);
  if (compact.system.length >= system.length) throw new Error("system prompt was not compacted");
  if (!compact.system.endsWith("FINAL_JSON_SCHEMA")) throw new Error("final response contract was not preserved");
  if (compact.messages.at(-1)?.content !== "آخرین سؤال کشاورز") throw new Error("latest farmer message was lost");
  if (compact.messages.reduce((sum, item) => sum + item.content.length, 0) > 2_600) {
    throw new Error("retry history exceeded its character budget");
  }
});


Deno.test("chat provider output cap stays within the database budget policy", () => {
  if (MAX_OUTPUT_TOKENS !== 500) {
    throw new Error("Groq max_tokens must not exceed the 500-token database budget cap");
  }
});
