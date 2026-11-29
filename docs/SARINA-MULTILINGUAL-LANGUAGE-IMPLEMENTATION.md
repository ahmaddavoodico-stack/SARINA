# SARINA Multilingual Language Intelligence
## اجرایی‌سازی زبان، دیکشنری چندزبانه و شناخت گفتار

- Status: Approved implementation specification
- Decision date: 2026-11-29
- Target repository: `ahmaddavoodico-stack/SARINA`
- Release surface: `main`
- Primary languages: Persian, Arabic, Azerbaijani Turkish, English
- Core principle: Human warmth in conversation; professional accuracy in decisions.

## 1. Binding product decisions

1. Four languages are first-class from the beginning: Persian, Arabic, Azerbaijani Turkish, English.
2. Each user has three independent preferences:
   - `ui_locale`: interface language.
   - `conversation_locale`: preferred language for text conversation and assistant replies.
   - `voice_locale`: preferred language for spoken replies.
3. Incoming speech is language-detected. SARINA replies in the user's saved `conversation_locale` (and uses `voice_locale` for audio), not automatically in the detected language. An explicit one-turn request such as “answer me in Arabic” overrides the preference for that turn only.
4. Detection is evidence, not a user preference update. A detected language must never silently overwrite the user's saved settings.
5. Language support is enabled in stages by capability: UI, dictionary/text normalization, STT, then TTS. Do not advertise voice capability until that language passes the acceptance tests.
6. The existing SARINA command center remains the sole orchestrator. This work adds language services and shared dictionary data; it does not create a second orchestrator.
7. Initial implementation is free/open-source-first. No paid API, subscription, or external service may be enabled without explicit approval and compliance with the existing monthly API budget.
8. The dictionary stores concepts separately from their language-specific terms. Translation is not assumed to be semantic equivalence.

## 2. Locale registry

Use BCP 47 locale tags and retain language and region separately where needed.

| Language | Initial locale | Additional variants |
|---|---|---|
| Persian | `fa-IR` | Other Persian locales later |
| Arabic | `ar` | Country/dialect variants such as `ar-IQ`, `ar-SA`, `ar-AE` when verified |
| Azerbaijani Turkish | `az-Latn-AZ` | `az-Cyrl-AZ` only when specifically required |
| English | `en` | `en-GB`, `en-US` |

Important distinction: Azerbaijani Turkish (`az`) is not Turkish of Türkiye (`tr`). Keep them separate in UI, dictionaries, speech evaluation, and analytics. Do not map one to the other as a fallback.

Arabic dialect is optional context, not a mandatory registration question. Begin with Modern Standard Arabic plus reviewed regional terms. Preserve the original user phrase.

## 3. Registration and preference behavior

### First-run sequence
1. Language choice (four approved languages).
2. Role/activity selection, translated into the chosen UI locale.
3. Identity/account creation using the existing authentication flow.
4. Minimal activity questions.
5. Enter the workspace; complete farm details progressively.

Do not add a long language questionnaire. On first selection, initialize all three preferences to the selected locale. In account settings, allow the user to change each independently.

### Persistence and recovery
- Persist preferences to an authenticated user-owned profile record with row-level security.
- Keep a short-lived local draft only to recover an interrupted onboarding flow; do not treat local draft as the authoritative preference.
- Save the selected locale before advancing to the next onboarding stage.
- If save fails, show a localized actionable error and do not silently advance.
- On retry, use an idempotent upsert so duplicate preference rows cannot be created.
- Do not lose role, identity, or entered data when the user changes language.
- Language changes must not change account identity, role, permissions, or country.
- Use the user's selected country only for phone formatting and regional context; do not infer language from country.

### RTL/LTR
- Set document direction from `ui_locale`: `fa` and `ar` are RTL; `az` and `en` are LTR.
- Apply direction at the app shell and component level where mixed-language content appears.
- Keep phone numbers, email addresses, IDs, URLs, and technical identifiers LTR even inside RTL pages.
- Avoid concatenating translated strings with dynamic values where ordering can break.

## 4. Language processing contract

For every incoming text or audio message, the language pipeline returns a structured result:

```ts
type LanguageDetection = {
  detectedLocale: string | null;
  confidence: number | null; // 0..1
  script: "Arabic" | "Latin" | "Cyrillic" | "Other" | null;
  source: "stt" | "text_detection" | "user_selected" | "unknown";
  needsClarification: boolean;
};

type LanguageContext = {
  uiLocale: string;
  conversationLocale: string;
  voiceLocale: string;
  detectedInputLocale: string | null;
  explicitTurnLocale: string | null;
};
```

Processing order:
1. Authenticate the user and load saved language preferences.
2. For audio, run multilingual STT with an optional user preference hint; retain the recognizer's detected language and confidence.
3. Normalize Unicode, punctuation, digits, and common spelling variants without destroying the original transcript.
4. Resolve candidate terms using locale, regional context, agricultural domain, and farm context.
5. Detect intent and extract entities only when evidence is sufficient.
6. If a critical entity or action is ambiguous, ask one concise clarification question.
7. Route the understood request through the existing SARINA command center.
8. Generate text in `explicitTurnLocale ?? conversationLocale`.
9. Generate audio in `voiceLocale`, unless the user explicitly requested a different spoken language for that turn.

### Confidence and safe fallback
- High confidence: process normally, while preserving the original utterance.
- Medium confidence: use context only to rank candidates; ask a clarification when the ambiguity could change a farm record, diagnosis, quantity, treatment, or action.
- Low confidence or unsupported language: do not guess. Ask the user to select a language or repeat the phrase, and offer text input.
- Never silently convert a local crop name, pesticide, fertilizer, disease, measurement, or irrigation method into a different concept.
- Never treat a speech-recognition transcript as confirmed farm data until the user confirms it when the data is consequential.

Initial operational thresholds (tune only from evaluation data):
- `>= 0.85`: high-confidence language candidate.
- `0.60–0.84`: medium-confidence; context-assisted.
- `< 0.60`: uncertain; clarify.
These are starting thresholds, not claims about model accuracy.

## 5. Canonical dictionary model

### Core entities

- `dictionary_concepts`: language-independent concepts with stable IDs, domain, scientific/technical definition, safety sensitivity, and lifecycle status.
- `dictionary_terms`: language-specific preferred terms linked to concepts; locale, script, register, definition, transliteration, and review status.
- `dictionary_aliases`: colloquial, spelling, dialect, and regional variants; linked to a term/concept with locale and region.
- `dictionary_pronunciations`: IPA or phonetic guidance, audio asset reference when licensed/available, and voice notes.
- `dictionary_examples`: reviewed example sentences with locale, translation, and source/review metadata.
- `dictionary_regions`: country, province/state, district, and dialect labels; no precise user location required.
- `dictionary_reviews`: reviewer, decision, reason, timestamp, and version.
- `language_feedback`: user-submitted unknown phrase or correction, consent state, anonymized context, and triage status.

### Required fields

Concept:
- `id` UUID
- `concept_key` unique stable key
- `domain` (irrigation, soil, crop, variety, pest, disease, nutrition, machinery, livestock, market, general)
- `definition`
- `technical_definition`
- `safety_level` (normal, caution, high)
- `status` (draft, reviewed, approved, deprecated)
- `created_at`, `updated_at`

Term:
- `id` UUID
- `concept_id` FK
- `locale` BCP 47
- `term_text`
- `normalized_text`
- `script`
- `register` (formal, standard, colloquial, technical)
- `is_preferred`
- `definition_simple`
- `definition_technical`
- `review_status`
- `source_type` and `source_note`
- `created_at`, `updated_at`

Alias:
- `id` UUID
- `concept_id` FK
- `term_id` nullable FK
- `locale`
- `region_id` nullable FK
- `alias_text`
- `normalized_alias`
- `meaning_note`
- `confidence`
- `review_status`

Feedback:
- `id` UUID
- `user_id` nullable FK
- `locale_detected`
- `locale_preferred`
- `phrase_original`
- `candidate_concept_id` nullable
- `context_domain`
- `consent_to_reuse`
- `status` (new, triaged, accepted, rejected)
- timestamps

### Integrity rules
- Unique concept key.
- Unique normalized preferred term per concept and locale where appropriate.
- Never enforce global uniqueness of a word across concepts: homonyms are valid.
- Preserve original spelling and phrase; normalization is a separate searchable field.
- Terms and aliases may map to multiple concepts if context is needed; return ranked candidates rather than forcing one.
- Use versioned review history; edits to approved safety-sensitive terms require a new review.
- Do not store raw voice recordings as dictionary training material by default.
- Do not expose one user's private conversation or personal farm data to other users or to public dictionary contributors.

### Approval states
1. `draft`: generated by SARINA/AI or entered by a user; not authoritative.
2. `reviewed`: checked for meaning and language quality.
3. `approved`: permitted for standard normalization and display.
4. `deprecated`: retained for historical lookup but not preferred.

AI-generated entries may be useful as retrieval candidates, but cannot self-approve. High-risk pesticide, disease, treatment, dosage, and safety terminology requires qualified review before authoritative use.

## 6. Initial dictionary seed

Seed by concept, not by raw translation lists. Initial domains:
1. Irrigation and drainage.
2. Soil texture, salinity, pH, and water quality.
3. Crop and tree names, cultivars, growth stages.
4. Plant symptoms, pests, and diseases.
5. Fertilizers and nutrients.
6. Machinery and farm infrastructure.
7. Harvest, storage, quality, and market.

For each concept, provide reviewed entries for `fa-IR`, `ar`, `az-Latn-AZ`, and `en` where available. Missing or uncertain entries remain explicitly missing; do not fabricate coverage.

Example seed concept:
- concept_key: `irrigation.surface.flood`
- Persian candidate: آبیاری سطحی / غرقابی
- Arabic candidate: الري السطحي / الري بالغمر (context-dependent)
- Azerbaijani candidate: local/standard term to be researched and reviewed; do not assume Turkish-of-Türkiye wording is identical.
- English candidate: surface irrigation; flood irrigation only when the method specifically fits.
- Important distinction: basin, border, furrow, and uncontrolled flooding are related surface methods, not interchangeable labels.

## 7. Existing SARINA implementation findings (main branch audit)

Observed on 2026-11-29:
- `src/App.tsx` already has a language selection and translated authentication copy.
- Existing UI language union includes `en | fa | ar | tr | es | fr | ur`; it does not represent Azerbaijani Turkish as a distinct locale.
- Existing UI copy is not yet consistently multilingual through role/activity onboarding and the authenticated workspace; several role and workspace strings remain Persian.
- `services/voice-runtime/app/main.py` uses multilingual faster-whisper, but the transcribe endpoint currently accepts only `auto`, `fa`, and `ar`.
- Voice runtime reports Persian and Arabic TTS only. Persian uses Tiny-Ava/Parisa; Arabic uses Piper. There is no verified Azerbaijani or English TTS capability in this runtime.
- Therefore four-language architecture and UI selection must not be confused with four-language end-to-end speech readiness.

## 8. Implementation boundaries and rollout

### Phase A — safe language foundation
- Replace the UI language union/options with the four product languages while retaining migration compatibility for existing stored locale values.
- Add a single locale registry and translation-key strategy; do not continue adding large inline language dictionaries to `App.tsx`.
- Persist the three user preferences securely.
- Apply RTL/LTR correctly to onboarding and authenticated shell.
- Translate the complete first-registration journey, validation errors, role selection, and essential welcome messages.
- Do not translate all legacy workspace content in one risky change; use a clear per-module coverage inventory.

### Phase B — dictionary data foundation
- Inspect existing Supabase schema and naming conventions before migration.
- Prepare additive, idempotent SQL migrations with foreign keys, indexes, RLS, and least-privilege policies.
- Keep dictionary reads available to authenticated users only where appropriate; only authorized reviewers/admins may approve or modify canonical entries.
- Keep user feedback private by default.
- Seed a small reviewed core vocabulary before bulk import.
- No destructive schema changes and no broad public write policy.

### Phase C — STT language detection
- Extend language validation to the four supported language codes only after checking actual Whisper model coverage and sample performance.
- Keep `auto` as default; allow a preferred-language hint without forcing it.
- Return detected locale and probability in the API response.
- Evaluate real Azerbaijani Turkish samples separately from Turkish-of-Türkiye.
- Keep original transcript and normalized transcript distinct.
- Do not claim reliable dialect recognition until measured.

### Phase D — TTS staged enablement
- Keep Persian and Arabic voices as currently configured, subject to regression testing.
- Evaluate open-source Azerbaijani and English TTS models for license, model size, naturalness, pronunciation, CPU/RAM, cold-start time, and offline hosting.
- Do not silently fall back to an unrelated language voice.
- If a user's preferred voice language is not ready, provide text in the preferred language and a clear localized notice; optionally ask permission to play another available language.
- Keep voice gender/style preference separate from language and model selection.

### Phase E — first-registration acceptance
Run the test matrix below on the production-facing `main` surface, using a controlled test account and no destructive changes to the real farm:
- Persian RTL registration.
- Arabic RTL registration.
- Azerbaijani Latin-script LTR registration.
- English LTR registration.
- Change UI language mid-onboarding; verify all entered fields and selected role remain.
- Reload/weak-network interruption; verify resume and no duplicate account/preference row.
- Speak each of the four languages; verify detected language and confidence.
- Verify reply text follows saved conversation locale, not detected input locale.
- Verify audio follows voice locale and only uses an explicitly approved voice.
- Ambiguous crop/chemical/measurement term must trigger clarification, not automatic farm-record mutation.

## 9. Acceptance gates

A language is marked:
- UI-ready only when the complete first-registration flow and essential navigation are translated and directionally correct.
- Dictionary-ready only when core terms have reviewed definitions and ambiguity behavior.
- STT-ready only after a representative test set passes measured language identification and transcription review.
- TTS-ready only after pronunciation, intelligibility, latency, and resource tests pass.

Initial quality targets (to be measured, not presumed):
- No data loss when switching locale or resuming registration.
- No duplicate account or preference rows on retry.
- 100% of first-registration controls and validation messages available in all four UI locales before each locale is publicly enabled.
- Zero silent language substitution for speech output.
- Zero automatic writes of low-confidence extracted entities to consequential farm records.

## 10. Security, privacy, and cost
- Enforce Supabase RLS on preference and feedback data.
- Users may read/update only their own preferences.
- Only designated reviewers/admins can approve canonical dictionary entries.
- Use aggregate, anonymized quality metrics; do not repurpose private conversations or raw audio without explicit consent.
- Cache public approved dictionary entries to reduce repeated database reads.
- No paid STT/TTS/translation API without explicit owner approval.
- Keep model and dictionary version metadata for reproducibility and rollback.

## 11. Definition of done
The first four-language registration architecture is complete when:
1. The four locale identities are distinct and consistently represented.
2. Three independent language preferences persist and restore correctly.
3. The entire first-registration journey is translated and RTL/LTR-correct in all four languages.
4. The dictionary schema supports concepts, terms, aliases, regions, pronunciations, examples, reviews, and feedback.
5. STT detection is wired to the language context without overriding user preferences.
6. TTS is capability-gated by tested language support.
7. The first-registration acceptance matrix passes on the main deployment.
8. All commits, migrations, build/deployment states, and tests are reported separately; a GitHub commit alone is not proof of production readiness.
