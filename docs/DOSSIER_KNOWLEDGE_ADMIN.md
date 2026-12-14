# SARINA dossier knowledge administration

## Purpose
Central administrators can create, edit, review, approve, publish and retire conversational dossier rules and scenarios without changing source code.

## Access and security
- The workspace is visible only in the authenticated central-admin navigation.
- Every RPC checks private.is_sarina_admin() server-side. Hiding the UI is not the security boundary.
- The knowledge table and audit table are not directly readable or writable by anon or authenticated.
- Admin operations run through narrow RPC functions. No browser client receives the service-role key.
- All create, edit, publish and retire actions write an audit snapshot.
- Historical versions are preserved by the existing knowledge version trigger.

## Workflow
1. Create a new entry or select an existing one.
2. Enter a stable slug, category, language, rule text, trigger terms, target dossier fields, confidence policy and scenario examples.
3. Save. The record is stored as a draft and is excluded from the runtime retrieval function.
4. Review the expected fields and any forbidden inferences in the scenarios.
5. Explicitly approve and publish. Only then can the conversation engine retrieve it.
6. Editing a published entry automatically moves the edited version back to draft. The previous published version is preserved in history; the changed rule is not used until it is approved again.
7. Retire a published rule to remove it from active retrieval without deleting its history.

## Scenario JSON shape
A scenario should normally include:
- farmer_message: a realistic farmer utterance;
- expected_fields: only fields supported by the utterance;
- forbidden_fields: fields the engine must not infer;
- expected_behavior: how SARINA should respond or clarify.

## Review standard
- Never treat an assistant example or model inference as a farmer-reported fact.
- Keep soil, irrigation-water and plant-health observations separate.
- Preserve the original unit and measurement basis.
- Do not infer export, sales or service consent from crop identity alone.
- Prefer one short clarification over an invented value.
- Agronomic advice and diagnosis require separate scientific knowledge sources and review; this bank governs dossier conversation behavior, not agronomic truth.
