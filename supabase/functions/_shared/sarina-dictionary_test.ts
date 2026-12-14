import {
  buildSarinaLanguageGuide,
  detectSarinaMessageLanguage,
  expandSarinaDictionaryTerms,
  matchSarinaDictionaryTerms,
} from "./sarina-dictionary.ts";

Deno.test("recognizes colloquial Persian salinity wording", () => {
  const ids = matchSarinaDictionaryTerms("خاکم شوره و برگ زرد نخل").map((entry) => entry.id);
  if (!ids.includes("salinity") || !ids.includes("date_palm") || !ids.includes("yellowing")) {
    throw new Error("Expected salinity, date palm and yellowing terms to match");
  }
});

Deno.test("recognizes Arabic agricultural terms", () => {
  const ids = matchSarinaDictionaryTerms("ملوحة التربة والري بالتنقيط").map((entry) => entry.id);
  if (!ids.includes("salinity") || !ids.includes("drip_irrigation")) {
    throw new Error("Expected Arabic soil salinity and drip irrigation terms to match");
  }
});

Deno.test("recognizes Azerbaijani crop and soil terms", () => {
  const ids = matchSarinaDictionaryTerms("xurma palması və torpağın şoranlığı").map((entry) => entry.id);
  if (!ids.includes("date_palm") || !ids.includes("salinity")) {
    throw new Error("Expected Azerbaijani date palm and salinity terms to match");
  }
});

Deno.test("expands non-Persian wording into stable SCI routing keywords", () => {
  const expanded = expandSarinaDictionaryTerms("الري بالتنقيط");
  if (!expanded.includes("آبیاری قطره‌ای") || !expanded.includes("drip irrigation")) {
    throw new Error("Expected dictionary expansion to include canonical routing keywords");
  }
});

Deno.test("detects clear language while respecting the preferred language for ambiguity", () => {
  if (detectSarinaMessageLanguage("برگ نخل زرد شده", "en") !== "fa") throw new Error("Persian not detected");
  if (detectSarinaMessageLanguage("الري بالتنقيط", "fa") !== "ar") throw new Error("Arabic preference not preserved");
  if (detectSarinaMessageLanguage("Torpağın şoranlığı", "fa") !== "az") throw new Error("Azerbaijani not detected");
  if (detectSarinaMessageLanguage("Hello, how is my farm?", "fa") !== "fa") throw new Error("Ambiguous English should not override preference");
});

Deno.test("builds a compact glossary and usage guide", () => {
  const guide = buildSarinaLanguageGuide("آبیاری قطره‌ای و شوری خاک", "fa");
  if (!guide.includes("Preferred response language") || !guide.includes("drip irrigation") || !guide.includes("salinity")) {
    throw new Error("Expected language policy and relevant glossary entries");
  }
});


Deno.test("recognizes southern Iranian colloquial irrigation and waterlogging phrases", () => {
  const irrigation = matchSarinaDictionaryTerms("ما آب میندازیم و آب تو زمین میمونه").map((entry) => entry.id);
  if (!irrigation.includes("irrigation") || !irrigation.includes("drainage")) {
    throw new Error("Expected colloquial irrigation and drainage wording to match");
  }
  const ponding = matchSarinaDictionaryTerms("پای درخت آب جمع میشه").map((entry) => entry.id);
  if (!ponding.includes("waterlogging")) throw new Error("Expected colloquial ponding phrase to match");
});

Deno.test("recognizes Iraqi Arabic colloquial salinity and palm wording", () => {
  const salinity = matchSarinaDictionaryTerms("المي مالح والأرض مالحة").map((entry) => entry.id);
  if (!salinity.includes("salinity")) throw new Error("Expected Iraqi colloquial salinity phrase to match");
  const palm = matchSarinaDictionaryTerms("النخلة تعبانة والورق مصفر").map((entry) => entry.id);
  if (!palm.includes("wilting") || !palm.includes("yellowing")) {
    throw new Error("Expected Iraqi colloquial palm health phrases to match");
  }
});

Deno.test("recognizes conversational Azerbaijani farm wording", () => {
  const ids = matchSarinaDictionaryTerms("torpaq duzludur, su duzludur və ağac saralır").map((entry) => entry.id);
  if (!ids.includes("salinity") || !ids.includes("yellowing")) {
    throw new Error("Expected conversational Azerbaijani salinity and yellowing phrases to match");
  }
});


Deno.test("recognizes FAO AGROVOC-aligned soil-water concepts in Arabic and Persian", () => {
  const arabic = matchSarinaDictionaryTerms("توازن التربة والماء ونظم ماء التربة وكمون الماء").map((entry) => entry.id);
  if (!arabic.includes("soil_water_balance") || !arabic.includes("soil_water_regime") || !arabic.includes("water_potential")) {
    throw new Error("Expected AGROVOC Arabic labels to match");
  }
  const persian = matchSarinaDictionaryTerms("ظرفیت زراعی خاک و توازن آب و خاک").map((entry) => entry.id);
  if (!persian.includes("field_capacity") || !persian.includes("soil_water_balance")) {
    throw new Error("Expected editorial Persian equivalents to match");
  }
});


Deno.test("includes FAO-aligned semantic definitions in the language guide", () => {
  const guide = buildSarinaLanguageGuide("توازن التربة والماء", "fa");
  if (!guide.includes("ورودی‌های آب") || !guide.includes("rainfall and irrigation")) {
    throw new Error("Expected the FAO-aligned concept definition in the language guide");
  }
});


Deno.test("recognizes FAO phytosanitary and soil-fertility terms in Arabic", () => {
  const ids = matchSarinaDictionaryTerms("مكافحة متكاملة للآفات وشهادة الصحة النباتية وآفة خاضعة للحجر الزراعي والإدارة المتكاملة لخصوبة التربة").map((entry) => entry.id);
  if (!ids.includes("integrated_pest_management") || !ids.includes("phytosanitary_certificate") ||
      !ids.includes("quarantine_pest") || !ids.includes("integrated_soil_fertility_management")) {
    throw new Error("Expected FAO phytosanitary and soil fertility terminology to match");
  }
});

Deno.test("recognizes additional FAO AGROVOC agricultural water and irrigation concepts", () => {
  const ids = matchSarinaDictionaryTerms("إدارة المياه الزراعية والري بقيادة المزارعين ومعدات الري").map((entry) => entry.id);
  if (!ids.includes("agricultural_water_management") || !ids.includes("farmer_led_irrigation") ||
      !ids.includes("irrigation_equipment")) {
    throw new Error("Expected the three new FAO AGROVOC water and irrigation concepts to match");
  }
  const persian = matchSarinaDictionaryTerms("مدیریت آب کشاورزی و تجهیزات آبیاری").map((entry) => entry.id);
  if (!persian.includes("agricultural_water_management") || !persian.includes("irrigation_equipment")) {
    throw new Error("Expected Persian editorial equivalents to match");
  }
});

Deno.test("recognizes documented southern Iraqi date-palm and rural agriculture terms", () => {
  const palm = matchSarinaDictionaryTerms("batla و kāra").map((entry) => entry.id);
  if (!palm.includes("date_palm_offshoot") || !palm.includes("date_palm_grafting")) {
    throw new Error("Expected documented palm offshoot and grafting terms to match");
  }
  const field = matchSarinaDictionaryTerms("fidān و mišrab و nāʕūr").map((entry) => entry.id);
  if (!field.includes("plough") || !field.includes("shallow_irrigation_gutter") || !field.includes("water_wheel")) {
    throw new Error("Expected documented field and irrigation terms to match");
  }
  const flood = matchSarinaDictionaryTerms("bāryāw").map((entry) => entry.id);
  if (!flood.includes("flooding_event")) throw new Error("Expected documented flooding term to match");
});


Deno.test("language guide prioritizes natural conversational speech over textbook style", () => {
  const guide = buildSarinaLanguageGuide("سلام، نخل‌هام ضعیف شدن؛ از کجا شروع کنیم؟", "fa");
  for (const phrase of [
    "thoughtful human agricultural companion",
    "everyday spoken vocabulary",
    "Build a conversation, not a lecture",
    "Ask at most one focused question at a time",
    "write for the ear",
  ]) {
    if (!guide.includes(phrase)) throw new Error("Missing conversational fluency rule: " + phrase);
  }
});

Deno.test("language guide avoids forced dialect imitation and repetitive filler", () => {
  const guide = buildSarinaLanguageGuide("شلون أعتني بالنخلة؟", "ar");
  if (!guide.includes("Never imitate a dialect caricature or force slang") ||
      !guide.includes("avoid repeating the same opening")) {
    throw new Error("Expected respectful dialect handling and varied conversational transitions");
  }
});

Deno.test("voice-oriented language guidance favors short, pronounceable sentences", () => {
  const guide = buildSarinaLanguageGuide("Please explain the irrigation schedule.", "en");
  if (!guide.includes("natural punctuation, pronounceable wording") ||
      !guide.includes("one idea per sentence")) {
    throw new Error("Expected voice-friendly response guidance");
  }
});


import { buildSarinaConversationPhraseGuide } from "./sarina-conversation-phrases.ts";

Deno.test("conversation phrase bank supplies natural patterns in all supported languages", () => {
  const cases = [
    ["fa", "خوش اومدی", "آبیاری"],
    ["ar", "شلون", "المزرعة"],
    ["az", "Salam", "təsərrüfat"],
    ["en", "How are things", "soil"],
  ] as const;
  for (const [language, greeting, topic] of cases) {
    const guide = buildSarinaConversationPhraseGuide(language);
    if (!guide.includes(greeting) || !guide.toLowerCase().includes(topic.toLowerCase())) {
      throw new Error("Missing natural conversation examples for " + language);
    }
  }
});

Deno.test("phrase bank marks regional Arabic as a draft and avoids mechanical scripts", () => {
  const guide = buildSarinaConversationPhraseGuide("ar");
  if (!guide.includes("not validated Basra or Maysan speech") ||
      !guide.includes("never repeat mechanically")) {
    throw new Error("Expected regional validation caveat and non-mechanical usage guidance");
  }
});

Deno.test("phrase bank includes empathy, clarification and practical next-step patterns", () => {
  const guide = buildSarinaConversationPhraseGuide("fa");
  for (const phrase of ["نگران‌کننده‌ست", "درسته؟", "بررسی کن"]) {
    if (!guide.includes(phrase)) throw new Error("Missing conversational intent example: " + phrase);
  }
});

Deno.test("recognizes expanded southern Iraqi farmer vocabulary without turning symptoms into diagnoses", () => {
  const water = matchSarinaDictionaryTerms("المي مالح ودور الماي متأخر والمي متجمع بالأرض").map((entry) => entry.id);
  if (!water.includes("salinity") || !water.includes("irrigation_turn") || !water.includes("waterlogging")) {
    throw new Error("Expected Iraqi salinity, irrigation-turn and waterlogging phrases to match");
  }
  const palm = matchSarinaDictionaryTerms("النخلة ضعيفة والسعف أصفر، وأكو صمغ على الجذع").map((entry) => entry.id);
  if (!palm.includes("wilting") || !palm.includes("yellowing") || !palm.includes("trunk_gummosis")) {
    throw new Error("Expected Iraqi date-palm observation phrases to match");
  }
});

Deno.test("recognizes expanded Azerbaijani agricultural vocabulary", () => {
  const water = matchSarinaDictionaryTerms("şoran torpaq, damcı suvarma və suvarma növbəsi").map((entry) => entry.id);
  if (!water.includes("salinity") || !water.includes("drip_irrigation") || !water.includes("irrigation_turn")) {
    throw new Error("Expected Azerbaijani salinity and irrigation terms to match");
  }
  const crops = matchSarinaDictionaryTerms("xurma pöhrəsi və cərgəarası əkin").map((entry) => entry.id);
  if (!crops.includes("date_palm_offshoot") || !crops.includes("intercropping")) {
    throw new Error("Expected Azerbaijani palm offshoot and intercropping terms to match");
  }
});

Deno.test("recognizes farm water source, regional area units and palm pest terminology", () => {
  const ids = matchSarinaDictionaryTerms("آب از کانال می‌آید؛ زمین دو دونم است و احتمال سوسک سرخرطومی باید بررسی شود.").map((entry) => entry.id);
  if (!ids.includes("water_source") || !ids.includes("dunum_area_unit") || !ids.includes("red_palm_weevil")) {
    throw new Error("Expected water source, dunum and red palm weevil terms to match");
  }
});
