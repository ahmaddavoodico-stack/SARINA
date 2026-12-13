import { buildSarinaEstimationGuide, extractTrustedSarinaSourceUrls, normalizeSarinaCurrency, normalizeSarinaUnit, sanitizeSarinaEstimate, toSarinaEstimateRow } from "./estimation-engine.ts";

Deno.test("Iranian toman and rial retain distinct display denominations", () => {
  const toman=normalizeSarinaCurrency("تومان"), rial=normalizeSarinaCurrency("ریال");
  if(toman?.code!=="IRR" || toman.displayUnit!=="toman") throw new Error("toman denomination was lost");
  if(rial?.code!=="IRR" || rial.displayUnit!=="rial") throw new Error("rial denomination was lost");
});
Deno.test("unit normalization preserves the measurement basis", () => {
  if(normalizeSarinaUnit("کیلوگرم/هکتار")!=="kg/ha") throw new Error("per-hectare basis was lost");
  if(normalizeSarinaUnit("مترمکعب")!=="m³") throw new Error("volume unit was not normalized");
});
Deno.test("unsourced model estimates cannot claim verified status or high confidence", () => {
  const result=sanitizeSarinaEstimate({
    schema:"SARINA_ESTIMATE_V1",domain:"market",subject:"خرمای برحی",metric:"قیمت هر کیلو",
    estimate_kind:"model_estimate",status:"verified",value:null,range:{min:300000,max:500000},
    unit:"کیلوگرم",currency:"تومان",confidence:"high",assumptions:["کیفیت متعارف"],
  });
  if(!result) throw new Error("valid estimate was rejected");
  if(result.status!=="indicative" || result.confidence!=="medium") throw new Error("unsupported certainty was not downgraded");
  if(result.currency_code!=="IRR" || result.currency_display_unit!=="toman") throw new Error("currency denomination was lost");
  if(result.range?.min!==300000 || result.range.max!==500000 || result.unit!=="kg") throw new Error("range or unit was corrupted");
});
Deno.test("external research without dated HTTPS provenance is downgraded", () => {
  const result=sanitizeSarinaEstimate({
    schema:"SARINA_ESTIMATE_V1",domain:"market",subject:"dates",metric:"retail price",
    estimate_kind:"research_report",status:"verified",value:4,unit:"USD/kg",currency:"USD",confidence:"high",
    source_name:"Claimed source",source_url:"http://example.com",as_of_date:"2026-02-31",
  });
  if(!result || result.estimate_kind!=="model_estimate" || result.status!=="indicative" || result.confidence!=="low") throw new Error("unsupported provenance was trusted");
  if(result.source_url!==null || result.as_of_date!==null || result.source_name!==null) throw new Error("untrusted provenance was retained");
});
Deno.test("invalid numeric payloads and inverted ranges are rejected", () => {
  const result=sanitizeSarinaEstimate({
    schema:"SARINA_ESTIMATE_V1",domain:"general",subject:"x",metric:"y",
    estimate_kind:"model_estimate",status:"indicative",value:null,range:{min:10,max:2},unit:"kg",confidence:"low",
  });
  if(result!==null) throw new Error("inverted range was accepted");
});
Deno.test("guide covers estimates, calculations, source evidence and currency", () => {
  const guide=buildSarinaEstimationGuide();
  for(const phrase of ["برآورد هوشمند","داده مشاهده‌شده با منبع","تومان","wholesale","exchange rate","estimates array","SARINA_ESTIMATE_V1","exact HTTPS URL","source name"]) {
    if(!guide.includes(phrase)) throw new Error("missing estimation rule: "+phrase);
  }
});

Deno.test("estimate persistence preserves provenance, currency, and ownership references", () => {
  const estimate=sanitizeSarinaEstimate({
    schema:"SARINA_ESTIMATE_V1",domain:"market",subject:"خرمای برحی",metric:"قیمت هر کیلو",
    estimate_kind:"research_report",status:"observed",value:null,range:{min:300000,max:500000},
    unit:"کیلوگرم",currency:"تومان",confidence:"medium",region:"خوزستان",as_of_date:"2026-12-12",
    source_name:"Market report",source_url:"https://example.org/report",assumptions:["درجه ممتاز"],
  }, ["https://example.org/report"], "Market report");
  if(!estimate || estimate.estimate_kind!=="research_report") throw new Error("trusted research estimate was downgraded");
  const row=toSarinaEstimateRow(estimate,{
    ownerUserId:"owner-1",farmId:"farm-1",conversationId:"conversation-1",assistantMessageId:"message-1",
  },0);
  if(row.owner_user_id!=="owner-1" || row.farm_id!=="farm-1" || row.assistant_message_id!=="message-1") throw new Error("owner or conversation scope was lost");
  if(row.range_min!==300000 || row.range_max!==500000 || row.currency_code!=="IRR" || row.currency_display_unit!=="toman") throw new Error("normalized values were not persisted");
  if(row.source_url!=="https://example.org/report" || row.as_of_date!=="2026-12-12") throw new Error("source provenance was lost");
});

Deno.test("only URLs present in server evidence can preserve external provenance", () => {
  const trusted=extractTrustedSarinaSourceUrls(
    "Approved source: https://example.org/prices?season=2026.",
    "Unrelated note: https://other.example/report",
  );
  if(!trusted.includes("https://example.org/prices?season=2026")) throw new Error("trusted URL was not extracted");
  const estimate=sanitizeSarinaEstimate({
    schema:"SARINA_ESTIMATE_V1",domain:"market",subject:"dates",metric:"price",
    estimate_kind:"external_observation",status:"observed",value:12,unit:"kg",
    source_name:"Approved source",source_url:"https://example.org/prices?season=2026",
    as_of_date:"2026-12-12",confidence:"medium",
  }, trusted, "Approved source");
  if(!estimate || estimate.estimate_kind!=="external_observation" || estimate.source_url!=="https://example.org/prices?season=2026") {
    throw new Error("server-backed external observation was not retained");
  }
});
