import {
  buildSarinaLanguageGuide,
  detectSarinaMessageLanguage,
  expandSarinaDictionaryTerms,
  matchSarinaDictionaryTerms,
} from "./sarina-dictionary.ts";

Deno.test("recognizes colloquial Persian salinity wording", () => {
  const ids = matchSarinaDictionaryTerms("خاکم شوره و برگ نخل زرد شده").map((entry) => entry.id);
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
  if (detectSarinaMessageLanguage("ملوحة التربة", "ar") !== "ar") throw new Error("Arabic preference not preserved");
  if (detectSarinaMessageLanguage("Torpağın şoranlığı", "fa") !== "az") throw new Error("Azerbaijani not detected");
  if (detectSarinaMessageLanguage("Hello, how is my farm?", "fa") !== "fa") throw new Error("Ambiguous English should not override preference");
});

Deno.test("builds a compact glossary and usage guide", () => {
  const guide = buildSarinaLanguageGuide("آبیاری قطره‌ای و شوری خاک", "fa");
  if (!guide.includes("Preferred response language") || !guide.includes("drip irrigation") || !guide.includes("salinity")) {
    throw new Error("Expected language policy and relevant glossary entries");
  }
});
