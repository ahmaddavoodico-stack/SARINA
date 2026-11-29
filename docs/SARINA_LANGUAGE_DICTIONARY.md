# SARINA Language Dictionary — v1.0.0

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
The first release contains 51 entries across soil, water, irrigation, plant nutrition, plant health, crops, climate, livestock, farm operations, measurement, post-harvest and markets. It is a maintained core vocabulary, not a claim that every crop, dialect, disease, or agricultural term in every region is already covered.
