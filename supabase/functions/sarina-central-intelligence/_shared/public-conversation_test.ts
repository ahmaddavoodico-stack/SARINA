import {
  formatMarketResearchReport,
  hasAffirmativeSalesIntent,
  isSocialAcknowledgementMessage,
  validatePublicConversation,
  isIsoDate,
  isStoreOfferReady,
  sanitizeProductivityProposal,
  sanitizeStoreOfferProposal,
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

Deno.test("farmer market overview separates retail, wholesale and importing countries without exposing sources", () => {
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
  if (!output.includes("قیمت در فروشگاه‌ها") || !output.includes("₹150")) {
    throw new Error("retail store prices were not presented");
  }
  if (!output.includes("قیمت خرید عمده") || !output.includes("قیمت عمده نیستند")) {
    throw new Error("missing wholesale price was not clearly disclosed");
  }
  if (!output.includes("هند، امارات و آلمان")) {
    throw new Error("importing countries were not presented");
  }
  if (output.includes("example.com") || output.includes("منبع داخلی") || output.includes("پیشنهاد نباید")) {
    throw new Error("internal sources or irrelevant recommendations leaked into the farmer-facing overview");
  }
});
