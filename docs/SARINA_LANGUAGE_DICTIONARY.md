# SARINA Language Dictionary — v1.5.0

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
Version 1.5.0 contains 69 curated entries. It retains the original 51 scientific core concepts, adds five initial AGROVOC-aligned concepts, adds four FAO/FAO-IPPC terminology concepts, and includes three additional AGROVOC water/irrigation concepts. Conversational recognition covers four standard languages and starter regional phrases for:
- Southern Iran / Khuzestan-style Persian: informal phrases for salinity, water remaining in the soil, ponding near trees, irrigation turns, yellowing leaves and drying palms.
- Iraqi colloquial Arabic: everyday wording for salty water/soil, irrigation, tired date palms and yellowing leaves.
- Conversational Azerbaijani: everyday phrases for salty soil/water, irrigation, yellowing and drying trees.

These are starter recognition phrases, not an exhaustive dialect atlas. Local speech varies by town, family and speaker. A match only helps SARINA understand the question; it does not establish a diagnosis or a verified farm condition. Before adding more region-specific phrases, collect farmer wording and have a bilingual agricultural reviewer confirm the intended meaning. The dictionary remains a maintained core vocabulary, not a claim that every crop, dialect, disease, or agricultural term is covered.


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
