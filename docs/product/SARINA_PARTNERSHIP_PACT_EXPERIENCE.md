# SARINA Partnership Pact — Product & UX Design

**Status:** Design baseline approved for implementation planning. This document defines the human-facing partnership experience; it does not claim that legal signing, invoicing, payment collection, or payout rails are operational.

## 1. Product intent

The Partnership Pact is the shared, understandable view of a professional engagement between a farmer and a verified specialist. It should feel like a clear shared plan, not a dense legal document.

**Promise to the farmer:** understand what will happen, what it costs, what is expected, and what choices remain yours — without having to interpret legal jargon.

**Promise to the specialist:** present expertise professionally, define scope and compensation clearly, preserve an agreed record, and track delivery and outcomes without losing control of professional judgment.

The Pact is not a new contract engine. It is the experience layer over SARINA's existing service-contract and specialist-case workflows.

## 2. Non-negotiable product principles

1. **One farm case, one collaboration path.** Reuse the existing farm, expert request, consultation, reports, weekly planner and contract records. Do not create duplicate case, chat, task or payment systems.
2. **Study request is not a service contract.** The initial request remains a request to study/review the farm. It may end with one-off advice and closure. A continuing engagement exists only after a specialist proposes defined services and both parties accept.
3. **Plain language, complete terms.** The farmer-facing Pact is concise and conversational. The complete terms snapshot remains available before acceptance.
4. **Two independent approvals.** A human-expert engagement is not accepted until both the farmer and the assigned verified specialist accept the same immutable version.
5. **No pressure or implied consent.** Questions, silence, viewing, or an AI assistant's summary never count as acceptance.
6. **Professional fairness.** Separate controllable deliverables from agronomic outcomes affected by weather, water, market conditions, farmer implementation, and other external factors. Do not imply guaranteed yield or results unless an explicitly lawful, measurable and bounded clause exists.
7. **Evidence and provenance.** Distinguish farmer-reported facts, measured results, recorded operations, regional estimates, specialist assessments and missing information.
8. **Mobile-first and low-bandwidth.** Persian RTL first, short sections, progressive disclosure, resilient loading and save/retry feedback.

## 3. Where the Pact lives

- **Farmer:** inside the relevant farm's existing specialist/case context. The Pact appears only when a specialist has issued a service offer; it must not become a new top-level farmer menu.
- **Specialist:** inside the assigned case and existing contracts workspace. The specialist can prepare and review an offer from the case context and later open the same Pact.
- **SARINA:** acts as explainer, information collector and workflow guide. It does not negotiate secretly, alter terms, accept on behalf of a party, or provide legal advice.

## 4. Pact overview — shared page

The top of the Pact contains:
- a warm, clear title based on the agreed shared goal;
- farm and case reference;
- farmer and specialist display names, with only necessary identity details;
- current lifecycle status and the next responsible party;
- start/end dates or an explicit duration;
- a compact progress indicator after activation.

The body contains six connected sections, not six separate menus:

### A. Shared goal
- The farmer's problem and desired improvement, summarized in plain language.
- The specialist's agreed service objective.
- Baseline and success indicators only when measurable evidence exists.
- Explicit note where the goal is directional rather than guaranteed.

### B. Specialist responsibilities
- Included activities: assessment, visits, advice, reports, follow-up, or other explicitly selected services.
- Number/frequency of visits and communication expectations, where agreed.
- Deliverables and due dates.
- Exclusions and work requiring a separate offer.

### C. Farmer responsibilities
- Information and access the farmer agrees to provide.
- Which recommendations/operations remain the farmer's decision and responsibility.
- Any agreed implementation, recordkeeping or payment duties.
- No blanket transfer of farm-operation responsibility to the farmer or specialist.

### D. Schedule and milestones
- Start and end date.
- Milestones, planned visits and report due dates.
- Link tasks to the existing specialist weekly planner and case record.
- A missed date is surfaced neutrally as delayed/needs discussion; it must not silently rewrite the agreement.

### E. Cost and payment
- Agreed amount, currency, pricing model, due dates and milestone conditions.
- Clearly separate the expert's fee from any third-party materials, travel, lab or input costs.
- Show invoice/payment status only from trusted server-confirmed records.
- Never imply that payment has been received merely because the Pact was accepted.
- Initial-stage SARINA platform fee remains zero under the existing policy; do not introduce new charges.

### F. Progress and results
- Milestone status, submitted reports, observations and supporting evidence.
- Initial baseline compared with later measurements only where comparable records exist.
- Attribute results carefully; do not claim causation from a simple before/after change.
- Both parties can see relevant updates within their authorization scope.
- Closing summary records completed work, outstanding items, results, limitations and any mutually agreed next step.

## 5. Farmer conversation — SARINA guide

SARINA asks only for information that is missing or needs explicit confirmation. It should reuse the specialist's proposal and existing case data instead of asking the farmer to repeat them.

Suggested conversational sequence:
1. "The specialist has proposed helping with [goal]. Is this the problem you want to work on?"
2. "The proposed work includes [short list]. Is that clear, or would you like me to explain any part?"
3. "The cooperation is planned for [duration], with [visits/reports/milestones]. Does this schedule work for you?"
4. "The agreed fee is [amount/currency], payable [schedule]. Are there any costs here you want clarified?"
5. "Your part is [short list]. The specialist's part is [short list]. Would you like to review the full agreement?"
6. Ask for explicit acceptance only after the farmer has had access to the full version and all required details are complete.

Conversation controls:
- explain this item;
- ask the specialist a question;
- request a change;
- review full terms;
- accept this version;
- decline this offer.

If the farmer requests a change, return the offer for specialist revision. The prior version remains preserved and cannot be accepted as if it were the revised version.

## 6. Specialist offer builder

The specialist prepares an offer from the assigned case:
- title and shared goal;
- service scope and exclusions;
- responsibilities of both parties;
- dates, visits and milestones;
- pricing model, amount, currency and payment schedule;
- deliverable and evidence requirements;
- optional outcome definition only when baseline, metric, measurement window, evidence source, attribution limits, excluded external factors, cap/floor and dispute window are defined.

The builder should prefill case facts and evidence provenance, but the specialist must review and own the final professional assessment. AI-generated text is a draft and must never be silently inserted as a binding term.

## 7. Lifecycle and version safety

The experience must reflect trusted server state, not local UI assumptions:

1. Study request received.
2. Specialist reviews the case.
3. Specialist provides one-off advice and closes the case, **or** prepares a continuing-service offer.
4. Offer is proposed as an immutable version.
5. Specialist acceptance and farmer acceptance are recorded independently against that same version.
6. Contract becomes accepted only when all required parties accept.
7. Delivery, milestones, reports and evidence are tracked.
8. Completion, mutual amendment, cancellation or dispute follows the supported workflow.

A revised offer creates a new version/snapshot and requires fresh acceptance from every required party. Preserve prior versions and audit events. Do not show "active", "signed", "paid" or "completed" unless the authoritative lifecycle record supports that exact state.

## 8. Legal, privacy and trust boundaries

- The concise view supplements; it does not replace; the complete terms.
- Full terms must be available before acceptance and downloadable/printable when supported.
- The parties, service scope, fee, duration, cancellation, pause, amendment, dispute handling and liability boundaries must be clear.
- Country/jurisdiction-specific templates and enforceability require qualified legal review before representing the flow as a legally signed electronic contract.
- Do not display an e-signature claim unless a compliant identity/signature process exists and is verified.
- Client-side code must not directly change contract lifecycle, acceptance, invoice, payment or settlement columns. Use the existing trusted workflow endpoint and database RPC boundary.
- Keep case and contract access participant-scoped. Do not expose unrelated farm data, private files, personal contact details or internal administrative notes.
- Every material change and approval must be auditable.

## 9. Existing SARINA foundations to reuse

- Specialist case: `expert_requests`, `expert_request_assignments`, `expert_consultations`, `expert_consultation_messages`, `expert_request_reports`.
- Case assistant: `expert_case_assistant_cases` and the provenance-aware specialist preparation evidence packet.
- Commercial agreement: `service_contracts`, including `source_request_id`, immutable `terms_snapshot`, version, schedule, pricing, party acceptance and lifecycle timestamps.
- Financial records: `contract_invoices`, `payment_transactions`, `contract_settlement_allocations`, `contract_audit_events`.
- Existing contract workflow: `sarina-contract-workflow` Edge Function and trusted database transitions.
- Specialist tasks: existing `ExpertWeeklyPlanner` / case operations workflow.

**Do not add a parallel agreement table, chat table, task table or payment ledger.** Before implementation, inspect the exact current migration definitions, applied migration history, RLS policies, grants, RPC signatures and Edge Function behavior. The existing contract document identifies migrations 015–018 as the contract foundation and explicitly states that a real payment provider, payout rail and jurisdictional legal review are not yet production-ready.

## 10. Implementation sequence

### Phase 0 — readiness audit (no schema changes)
- Confirm the current deployed/source branch and Vercel release state.
- Read migrations 015–018 and current live migration history.
- Verify contract workflow Edge Function and RPC transitions, idempotency, audit events and participant authorization.
- Verify farmer and specialist entry points and current case-to-contract linkage.
- Verify which planner fields can safely be linked to milestones without duplicate task storage.

### Phase 1 — shared Pact read experience
- Build a reusable, responsive Pact overview from existing contract records.
- Render six sections with progressive disclosure.
- Add clear empty, loading, stale and error states.
- Show exact next action and responsible party.
- No new acceptance controls until the workflow audit is complete.

### Phase 2 — specialist offer preparation
- Add case-prefilled offer builder using existing contract draft/proposal workflow.
- Validate scope, duration, price and payment schedule.
- Preserve immutable version snapshots and audit trail.

### Phase 3 — farmer guided review
- Add SARINA's concise conversation using only missing/unclear fields.
- Add explain, ask-question, request-change and full-terms actions.
- Connect explicit acceptance to the existing trusted workflow only.

### Phase 4 — delivery and outcomes
- Link accepted milestones to existing weekly planner tasks and case reports.
- Show progress and evidence in the Pact without duplicating source records.
- Add completion summary and mutually approved amendment/cancellation flows only where server-side support exists.

### Phase 5 — role/security and release verification
- Test farmer, assigned verified specialist, unassigned specialist, unverified specialist and admin.
- Test cross-farm/cross-case access, stale versions, repeated submissions, concurrent acceptance, declined/revised offers and partial failures.
- Verify Persian RTL, mobile, weak-network recovery, accessibility and full-terms access.
- Build, run smoke tests, then follow the project's production deployment and alias verification gates.

## 11. Acceptance criteria

- A study request can be closed after one-off advice without creating a service contract.
- A continuing service offer is visibly distinct from a study request.
- Farmer and specialist see the same terms version and shared goal.
- Contract acceptance requires all required parties to accept that exact version.
- Any material edit invalidates prior acceptances for the new version.
- Each of the six sections is sourced from authoritative records or explicitly marked missing.
- No AI-generated assumption is presented as fact or binding term.
- Progress is connected to existing case/planner records, with no duplicate source of truth.
- Payment status is server-confirmed; no client can fabricate a payment or payout.
- Legal signing and enforceability are not overstated.
- No new top-level navigation item is required for the farmer.
