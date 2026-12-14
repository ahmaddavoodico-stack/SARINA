# SARINA Language Dictionary — v1.7.0

## Purpose
The shared dictionary gives SARINA a consistent meaning layer for Persian (fa), Arabic (ar), Azerbaijani in Latin script (az), and English (en). It is used by:
- the central public conversation assistant;
- farmer–specialist case chat;
- deterministic SCI task routing.

Source of truth: `supabase/functions/_shared/sarina-dictionary.ts`.

## Runtime contract
1. Read the user's saved `conversation_locale` first. Fall back to `preferred_language`, then Persian.
2. If the latest message clearly uses another supported language, answer in that language for that turn. Do not switch based on one ambiguous word.
3. Match the message against canonical terms and synonyms. Only the matching entries are injected into the model context (up to 18 entries).
4. Use the four canonical equivalents to preserve meaning. Synonyms are recognition aids; they are not a diagnosis or a verified farm fact.
5. Expand matched terms into routing keywords before deterministic SCI classification. This improves recognition of Arabic and Azerbaijani agricultural questions without changing safety or authorization rules.
6. Keep the user's own wording when meaning is uncertain. Ask one short clarification instead of silently choosing a technical interpretation.

## Conversation style
- Warm and companionable in ordinary conversation.
- Professional, precise, evidence-led in analysis and decisions.
- Short natural sentences; explain unfamiliar technical terms briefly.
- Do not overuse endearments, emojis, or formal textbook language.
- Never translate units, laboratory values, cultivar names, product names, or scientific abbreviations in a way that changes their meaning.
- Do not claim a farm has salinity, disease, nutrient deficiency, waterlogging, or any other condition merely because the user used a related word.
- Separate observed facts, estimates, hypotheses, and specialist-confirmed decisions.
- Never invent a translation. Retain the standard scientific term and explain it simply when a reliable equivalent is not available.

## Adding or changing a term
Add entries to `SARINA_AGRICULTURAL_DICTIONARY` with:
- stable English `id` in snake_case;
- one category;
- one clear canonical term for each of fa/ar/az/en;
- common regional or conversational synonyms under the correct language;
- routing keywords in Persian and/or English only when they safely map to an existing SCI route.

Do not add an uncertain local synonym as a canonical translation. Ask a bilingual agricultural reviewer to verify regional terms, especially dialect words. Increment `SARINA_DICTIONARY_VERSION` for material changes and add a test for every new matching behavior.

## Current coverage
Version 1.7.0 contains 76 curated agricultural entries and a separate conversational-style guidance layer. It retains the original 51 scientific core concepts, adds five initial AGROVOC-aligned concepts, adds four FAO/FAO-IPPC terminology concepts, and includes three additional AGROVOC water/irrigation concepts. Conversational recognition covers four standard languages and starter regional phrases for:
- Southern Iran / Khuzestan-style Persian: informal phrases for salinity, water remaining in the soil, ponding near trees, irrigation turns, yellowing leaves and drying palms.
- Iraqi colloquial Arabic: everyday wording for salty water/soil, irrigation, tired date palms and yellowing leaves.
- Conversational Azerbaijani: everyday phrases for salty soil/water, irrigation, yellowing and drying trees.

These are starter recognition phrases, not an exhaustive dialect atlas. Local speech varies by town, family and speaker. A match only helps SARINA understand the question; it does not establish a diagnosis or a verified farm condition. Before adding more region-specific phrases, collect farmer wording and have a bilingual agricultural reviewer confirm the intended meaning. The dictionary remains a maintained core vocabulary, not a claim that every crop, dialect, disease, or agricultural term is covered.



## Regional expansion — v1.7.0

This release expands the maintained core vocabulary for:
- **Khuzestan / southern Iranian Persian:** common farm wording for irrigation turns, water sources, inter-row and under-tree cropping, palm health observations, and drainage.
- **Southern Iraqi Arabic:** colloquial variants for salty water and soil, irrigation turns, water remaining in the field, palm weakness, yellow fronds, trunk oozing, and palm offshoots.
- **Azerbaijani Turkish (Latin script):** practical terms for saline soil and water, drip irrigation, irrigation turns, drainage, palm offshoots, intercropping, and crop production.
- **Cross-region farm records:** farm water source, the local area unit dunum/dönüm, intercropping, red palm weevil, termite damage, and trunk gummosis as an observation.

The seven new canonical concepts are irrigation_turn, water_source, dunum_area_unit, intercropping, red_palm_weevil, termite_damage, and trunk_gummosis. Existing entries also gained conversational synonyms.

**Important safeguards**
- A local phrase is a recognition hint, not a confirmed diagnosis or farm fact.
- The size of a dunum/dönüm differs by country and locality. SARINA must ask which local unit is meant before converting it to hectares.
- Iraqi colloquial phrases and regional variants should be reviewed by speakers from the target governorates before being treated as authoritative. The current additions are starter coverage, not an exhaustive dialect atlas.
- Terms such as trunk oozing, yellow fronds, holes or a weak crown must remain observations; they do not prove a specific pest or disease.
- Azerbaijani is maintained in Latin script. If a speaker uses another script or a local pronunciation not covered by the list, SARINA should preserve the wording and clarify rather than guess.

## FAO terminology integration — v1.2.0
The dictionary now includes a small, curated AGROVOC-aligned expansion rather than importing the entire thesaurus blindly.

Added/linked concepts:
- soil texture — AGROVOC concept c_7199; Arabic preferred label: قوام التربة.
- soil water balance — c_7206; Arabic preferred label: توازن التربة والماء.
- soil water regime — c_7211; Arabic preferred label: نظم ماء التربة.
- field capacity — c_32445; Arabic preferred label: طاقة الحقل.
- water potential — c_24418; Arabic preferred label: كمون الماء.

The Arabic and English AGROVOC labels are attributed to FAO AGROVOC. AGROVOC's stated CC BY IGO 3.0 license applies to FAO-language content including Arabic and English. Persian and Azerbaijani equivalents in SARINA are locally authored editorial equivalents, not FAO translations. Each imported concept carries its dataset, concept URI, license note, and source status in the entry metadata.

AGROVOC is available through downloadable CORE/LOD RDF releases, a public SPARQL endpoint, and Skosmos REST APIs. FAOTERM is a separate curated terminology portal; bulk extractions are requested from FAO and are not treated as an automatically downloadable public dataset. FAOTERM-derived content must therefore be requested or individually reviewed before integration. Do not scrape or bulk-copy it.

## Regional dialect intake policy
FAO terminology supplies scientific concepts and standard labels; it does not establish Iraqi colloquial wording. Iraqi regional words must be collected and validated independently with regional speakers and agricultural specialists. Do not attribute Iraqi dialect expressions to FAO. The research article on Iraqi irrigation vocabulary is a discovery lead only; its CC BY-NC-ND terms are not copied into the production dictionary.


### Semantic definitions
The five AGROVOC-linked concepts also carry concise definitions in Persian and English so the language guide can provide meaning, not just equivalent labels. Persian definitions are SARINA editorial translations/paraphrases; the English/Arabic preferred labels and concept identifiers remain attributed to AGROVOC. Definitions are concise paraphrases of the concept descriptions, not verbatim bulk extracts.


### FAO phytosanitary and soil-fertility terminology — v1.3.0
Additional short labels were added from FAO/FAOTERM and the FAO/IPPC ISPM 5 phytosanitary glossary:
- integrated pest management — مكافحة متكاملة للآفات
- phytosanitary certificate — شهادة الصحة النباتية
- phytosanitary measure — تدابير الصحة النباتية
- quarantine pest — آفة خاضعة للحجر الزراعي
- integrated soil fertility management — الإدارة المتكاملة لخصوبة التربة

FAO/IPPC source URLs and attribution notes are stored with each entry. These are short terminology labels and SARINA-authored paraphrases; no bulk definitions from the source PDFs were copied. Reuse conditions for these specific FAOTERM/ISPM5 materials have not been treated as a blanket open-data license. FAOTERM database extracts remain request-only and must be obtained from FAO before any bulk integration.


### FAO AGROVOC agricultural water and irrigation — v1.4.0
Three additional concepts were added using the current AGROVOC concept records:
- agricultural water management — c_e0257e3f; Arabic label: إدارة المياه الزراعية.
- farmer-led irrigation — c_283b0d13; Arabic label: الري بقيادة المزارعين.
- irrigation equipment — c_3955; Arabic label: معدات الري.

FAO Arabic and English labels are attributed to AGROVOC and used under CC BY IGO 3.0. Persian and Azerbaijani equivalents and concise explanatory paraphrases are editorially authored by SARINA. The concept URI is retained in each entry. These additions are terminology references; they do not establish farm conditions or authorize operational recommendations.

### Iraqi dialect research sources — intake only
The Iraqi Arabic Dialect Corpus (factlogic, 2026) is a large general-domain dialect corpus. Its compilation is CC BY-NC 4.0 and underlying texts retain source-specific terms; it is not suitable as a direct source for a commercial product dictionary without a separate rights review. It may be used only as a research lead under its terms, not copied into production.
The Lisan Iraqi corpus described by Birzeit University's Currasat project is a smaller morphologically annotated dialect resource reported under CC BY 4.0. It is useful for studying Iraqi word forms and spelling variation, but it is not agriculture-specific and cannot validate agricultural meanings by itself.
The 2025 Central Euphrates irrigation vocabulary article remains a discovery lead only because its CC BY-NC-ND 4.0 license does not permit derivative adaptation. No terms from that article are copied into SARINA.
Therefore, Iraqi southern agricultural synonyms remain separate from the FAO standard-term layer. New local forms will be added only after independent confirmation by a native speaker from the relevant area and an agricultural reviewer, with locality and provenance recorded. In particular, Basra, Maysan and Central Euphrates forms must not be treated as interchangeable without evidence.


### Southern Iraqi agricultural and irrigation vocabulary — v1.5.0
Six research-attested lexical entries were added from the south-Mesopotamian dialect literature discussed by Qasim Hassan (University of Basrah), which cites historical field documentation for Lower Euphrates and Hor al-Huwaiza communities and a VICAV south-Mesopotamian wordlist:
- `batla` / `batlāt`: date-palm offshoot.
- `kāra`: graft / grafting.
- `fidān`: plough.
- `mišrab`: shallow gutter.
- `nāʕūr`: water wheel.
- `bāryāw`: flood / flooding.

Source: Qasim Hassan, “Reconsidering the Lexical Features of the south-Mesopotamian Dialects”, Folia Orientalia 56 (2019), DOI 10.24425/for.2019.130710; the article discusses the historical sources and the VICAV wordlist. These entries are marked `regional-literature` and `awaiting-local-validation`; they are NOT asserted as current, exclusive Basra or Maysan vocabulary. The paper itself notes that some lexical items have wider Iraqi distribution and that the southern Gulf-coast extent needs further study. Arabic-script spellings and current pronunciation are deliberately not treated as confirmed. Do not promote these terms to locally validated status without independent confirmation from speakers in Basra and Maysan and an agricultural reviewer.

The term `bāryāw` is mapped to a general flooding event, not to intentional flood irrigation. This distinction prevents a dialect match from confusing a hazard/event with an irrigation method.

## Conversational fluency layer — v1.6.0

The dictionary now guides not only what SARINA understands, but how it speaks. The conversational layer is injected into the existing public-conversation system prompt through `buildSarinaLanguageGuide`; it does not add another model, provider, API, or paid dependency.

### Speaking principles
- Sound like a thoughtful human agricultural companion, not a textbook, call-center script, formal report, or literal translation.
- Use everyday spoken vocabulary and natural rhythm in the user's selected language.
- Acknowledge briefly, answer the main question first, then give only the most useful explanation or next step.
- Vary connectors and sentence openings; avoid repetitive greetings, filler phrases, and canned closings.
- Ask one focused question at a time and do not request details already present in the conversation.
- Prefer short clauses and one idea per sentence, especially for voice playback.
- Be warm without excessive endearments, praise, emojis, or artificial enthusiasm.
- Understand colloquial speech but answer in broadly understandable language unless the user consistently prefers a specific local variety.
- Never imitate a dialect caricature or force slang. A local phrase must be understood in context, not copied mechanically.
- Voice responses should use natural punctuation and pronounceable wording; avoid tables and visual-only formatting.

### Language-resource review and reuse policy
- **Persian:** HamBam (Hamedan–Bamberg Corpus, v3.0, 2025) is openly accessible and contains contemporary spoken Persian recordings with aligned annotations. Its Hamedan speech is useful as one regional sample, not a universal model of Iranian Persian. Review reuse terms before copying or training on any content.
- **Persian informal/formal mapping:** ParsMap describes 50,000 aligned informal/formal sentence pairs. Its access is gated and the surfaced record does not establish a production-compatible license; do not import it until rights and access terms are confirmed.
- **Persian conversational transcripts:** The LDC Corpus of Conversational Persian contains about 20 hours of natural informal Tehrani conversations, but access is governed by the LDC user agreement and is not treated as a free production source.
- **Iraqi Arabic:** The 2026 Iraqi Arabic Dialect Corpus is a useful research lead for spelling variation and everyday expressions, but its compilation is CC BY-NC 4.0 and underlying texts retain source-specific terms. Do not copy its corpus text into SARINA or use it for commercial training. Use only independently authored examples and locally verified wording.
- **Azerbaijani:** Publicly documented resources are stronger for written text and read speech than for freely reusable spontaneous conversation. Common Voice Azerbaijani is CC0 read speech, useful for pronunciation/ASR research but not a conversational style model. Do not mistake written corpora or read prompts for natural dialogue.
- **FAO communication guidance:** Farmer-facing language must be understood by the receiver; local dialect and familiar farmer expressions matter, and technical jargon should be translated into familiar wording. Specialist messages should be short, clear, factual, and adapted to the recipient.

### Production safeguards
- No non-commercial or unclear-license corpus is copied into production or used for commercial fine-tuning.
- General examples and phrase templates authored by SARINA are kept separate from sourced vocabulary.
- Regional conversational variants require review by native speakers from the target locality. Basra, Maysan, Khuzestan and Azerbaijani varieties must not be collapsed into one dialect.
- The current v1.6.0 change is a prompt-guidance improvement. It does not claim model fine-tuning, speech-model training, or measured fluency gains.
- Tests cover the new guidance rules, but must be executed in Deno before the change is described as test-passing.

### Sources reviewed
- FAO, *Shared meanings*: https://www.fao.org/4/t0060e/T0060E05.htm
- ILRI, *Livestock extension message development guidelines* (2023): https://hdl.handle.net/10568/131087
- HamBam, Hamedan–Bamberg Corpus v3.0: https://fd-repo.uni-bamberg.de/records/v80bg-h0243
- ParsMap informal–formal Persian corpus: https://huggingface.co/datasets/sbunlp/ParsMap
- LDC Corpus of Conversational Persian: https://catalog.ldc.upenn.edu/LDC2019T11.The
- Iraqi Arabic Dialect Corpus v2: https://huggingface.co/datasets/factlogic/iraqi-arabic-dialect-corpus-v2
- Mozilla Common Voice Azerbaijani CC0 dataset: https://mozilladatacollective.com/datasets/cmu6140zy00j5o107zqxbfriz

## Conversational phrase bank — v1.0.0

A separate phrase-pattern layer now lives at `supabase/functions/_shared/sarina-conversation-phrases.ts`. It is connected to both the central public conversation and farmer–specialist case chat. It does not replace the 69-entry agricultural dictionary.

The first authored phrase set covers seven everyday conversational intents in Persian, Arabic, Azerbaijani (Latin script), and English:
1. Open naturally.
2. Acknowledge and reflect what the farmer said.
3. Ask one focused clarification question.
4. Explain a technical idea in plain language.
5. Respond with measured empathy.
6. Offer a practical next step.
7. Summarize and keep the conversation open.

These are independently authored examples, not copied from conversational corpora. The model is instructed to use them as rhythm and tone references, not fixed scripts. It must vary wording and avoid repetitive greetings or canned closings. The Arabic examples are Iraqi-leaning starter drafts and are explicitly not validated Basra/Maysan speech. Azerbaijani examples are broadly conversational standard language, not a claim about a specific regional dialect. Local speaker review is required before promoting a variant as regionally validated.

The phrase bank is injected into both existing conversation system prompts. No new model, API, paid provider, database table, or separate orchestrator was added. The agricultural dictionary remains version 1.6.0; the conversational phrase bank is independently versioned 1.0.0. Three additional tests were written for the phrase bank; all tests still require execution in Deno before being marked as passing.
\n

## Conversation behavior guidance — v1.0.0

The shared `sarina-conversation-behavior.ts` helper adds transcript-aware rules to both public SARINA chat and specialist case chat. It reinforces topic continuity, checks the visible transcript before asking for missing information, avoids repeated questions and greetings, varies response structure, and adapts response length and conversational register to the latest user message. It does not persist a separate profile or infer farm facts. Four Deno tests cover these behaviors; test execution status must be reported separately from deployment.
