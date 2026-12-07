# Role-Based Needs Assessment, Action and SAI Learning

## Purpose
SARINA turns shared, authorized farm and regional infrastructure data into a trusted service network. SCI identifies and prioritizes needs; each role receives only information and analysis it may see; referrals are tracked through the existing task/action lifecycle; SAI compares the original assessment with verified outcomes.

This is an architecture and implementation contract, not a claim that role dashboards, live dispatch, or outcome persistence are already active.

## 1. One evidence base, role-scoped reports
The map, fields, irrigation and drainage infrastructure, farm assets, water/soil/crop records, weather context, service cases and regional records are the shared evidence base. Do not create competing copies or a second orchestrator.

Every fact must preserve evidence ID and scope (field, farm or region), source, observation/retrieval time, last-checked time, provenance (observed, inferred or confirmed), confidence, limitations, and role visibility.

Role-specific output:
- Farmer: own farm/field needs, uncertainty, priorities and next actions.
- Specialist: authorized case/farm/field context and technical recommendations at field or whole-farm scope, not automatic per-tree targeting.
- Company: aggregated authorized demand relevant to products/services; no private farm identity or records by default.
- Organization: authorized regional infrastructure and support needs, aggregated where possible.
- Central admin: cross-role operational overview only within central-admin authorization; audited and purpose-limited.

A report is derived from the same source facts, not a separate source of truth. A role filter is not a substitute for server-side authentication, RLS, tenant checks and authorization.

## 2. Need assessment and evidence discipline
Each need carries category, scope, severity, urgency, confidence, status (detected, needs_confirmation, confirmed, declined or resolved), its own role-visibility policy, evidence references and proposed action. Visibility of a need is checked independently from visibility of its supporting evidence.

A detected need is not a confirmed shortage. Distinguish observed facts, system inferences and human/specialist-confirmed conditions. Missing values must not become zero or certainty. Show source, last checked and confidence. Needs without evidence visible to a role must not appear in that role's report.

## 3. Referral, action and follow-up
Use the existing central SCI coordinator and canonical task/action lifecycle. Do not create a second orchestrator or parallel task system.

A need may be referred to an authorized specialist, company or organization. Before dispatch: verify recipient eligibility and scope; obtain required farmer/subject consent; require explicit human approval; persist referral correlation to the need and canonical action/task; record status changes, actor, timestamps and evidence; verify completion with the relevant party.

A suggested or stored referral is not a completed action. A proposal awaiting consent/approval remains pending. No purchase, payment, external contact, publication, physical action, or automatic procurement is authorized by this contract.

## 4. SAI outcome learning
SAI compares two distinct questions: was the original need actually present, and what happened after the proposed/approved action?

Capture verified outcome, verification actor, timestamp and traceable evidence. Outcomes may be resolved, partially resolved, not resolved, unavailable or unknown. Keep need-confirmation separate from action success: a false-positive assessment is not the same as a failed service.

System-only or unsupported outcomes are not eligible as verified learning evidence. Unresolved and unknown cases remain not comparable. Learning signals retain provenance and remain reviewable; they must not silently rewrite agronomic rules or automatically trigger interventions.

## 5. Implementation boundary and safety gates
- The pure role-needs-cycle policy module provides deterministic role filtering, referral gating and outcome comparison.
- Inputs must already be authorized by server-side RLS and identity checks.
- The module does not read/write the database, dispatch agents, call providers or grant permissions.
- Durable storage, RLS policies, role-specific UI, referral adapters and SAI evidence ingestion require separate schema/security review and tests before activation.
- No production migration, live data change, merge to development/main, or deployment is included in this step.

## Acceptance criteria
1. A report contains only facts explicitly visible to its role.
2. A need with no visible evidence is omitted from that role's report.
3. A possible need is not mislabeled as a confirmed shortage.
4. Referral dispatch is blocked unless consent and human approval are both present.
5. Every real action can be traced to a need and canonical task/action record.
6. SAI rejects system-only or unreferenced outcomes as verified learning.
7. Verified need confirmation and action result are compared independently.
8. The existing central SCI coordinator remains the only orchestrator.


## 6. Central-admin approval gate for report access

Approval of an organization, company or specialist is separate from permission to receive needs reports. During approval, the central administrator explicitly chooses a report-access level and, where relevant, one or more active administrative regions.

Available access profiles:
- Organization: no report access; regional aggregate summary; regional infrastructure operations summary; or only authorized referrals.
- Company/supplier/buyer: no report access; aggregated demand summary; or region-filtered aggregated demand.
- Specialist: no report access; assigned cases only; regional technical summary; or assigned cases plus regional technical summary.

Regional report levels require explicit region selection within the approved entity's country. Assigned-case/referral access is limited to records formally routed to that recipient and remains subject to the farmer's consent and the relevant case authorization. Company demand reports never grant farmer identity, farm-level raw records, or private case access.

The grant is stored separately from the account role and approval status, with a central-admin audit record. Suspension/rejection of a specialist clears report access. The report-access table is not directly readable or writable by browser roles; admin RPCs enforce the grant rules. The grant is a policy input for SCI report delivery, not a standalone permission to query raw farm data.

The approval UI allows the central administrator to revise the report grant later from the approved application record; specialist grants can also be revised from the specialist verification workspace. A SQL security regression test covers direct browser-role access and RPC execution boundaries. The approval UI, test and migration are staged on the integration branch. The database migration must be reviewed and applied through the approved migration process before these controls become active in the deployed system.


The SCI contract also includes a deterministic report-delivery gate: company and regional aggregate reports require at least five independent subjects, an explicitly granted region, and no farmer identity or raw farm records. Organization operational summaries follow the same aggregate privacy rule. Specialist/organization case reports require a formal referral, assignment to that recipient and consent. The gate is policy logic only; the report-serving endpoint must call it with grants fetched from the protected database before returning any report.


## 7. Protected SCI report delivery boundary

The staged migration adds a canonical `sarina_need_reports` artifact store and `sarina_need_report_deliveries` audit trail. Both are RLS-enabled and unavailable to browser roles; trusted server-side SCI producers use the service role to create report artifacts. The recipient cannot submit their own role, region, access level, consent flags, or report payload to the delivery API.

The staged `sarina-report-delivery` Edge Function authenticates the caller, resolves their SARINA identity and approved entity, loads the stored artifact and current central-admin grant using the server-only service role, loads the grant's region scope, calls `canDeliverNeedReport`, writes an allow/deny audit event, and only then returns the payload. Entity verification/active owner membership and current specialist verification are rechecked at delivery time.

The artifact schema supports regional summaries, regional operations, demand summaries, assigned cases, authorized referrals and regional technical summaries. It is a secure delivery boundary, not yet a complete report-generation pipeline: SCI still needs to populate artifacts from validated source records and trace each case referral to its canonical task/consent evidence. The migration and Edge Function are staged only; the database migration is not applied and the function is not deployed.


Specialist assigned-case delivery has an additional live check: the endpoint re-reads the canonical `expert_requests` record and requires that it is assigned to the exact recipient expert, is not draft/cancelled, and has `consent_at` plus `consent_scope.expert_consultation = true`. The report artifact is bound to that canonical request by `case_request_id`; caller-supplied consent or assignment claims are never accepted.
