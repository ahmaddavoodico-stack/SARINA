import {
  buildRoleScopedReport, canDispatchReferral, canDeliverNeedReport, canDeliverAuthorizedOrganizationReferral, compareNeedWithActionOutcome,
  type NeedAssessment, type NeedEvidence,
} from "./role-needs-cycle.ts";

const evidence: NeedEvidence[] = [
  { id: "e-farm", scope: "farm", visibility: ["farmer", "specialist", "central_admin"],
    kind: "observed", source: "farmer_report", observedAt: "2026-11-29T10:00:00Z",
    lastCheckedAt: "2026-11-29T10:00:00Z", confidence: 0.8, summary: "Drainage concern reported" },
  { id: "e-market", scope: "region", visibility: ["company", "organization", "central_admin"],
    kind: "inferred", source: "regional_demand_signal", observedAt: "2026-11-29T10:00:00Z",
    lastCheckedAt: "2026-11-29T10:00:00Z", confidence: 0.6, summary: "Possible equipment demand" },
];
const needs: NeedAssessment[] = [
  { id: "n-farm", category: "drainage", scope: "farm", severity: "high", urgency: "soon",
    status: "needs_confirmation", visibility: ["farmer", "specialist", "central_admin"],
    confidence: 0.7, evidenceIds: ["e-farm", "e-market"],
    proposedAction: "Specialist review" },
];

Deno.test("role report includes only evidence visible to that role", () => {
  const farmer = buildRoleScopedReport({ role: "farmer", generatedAt: "2026-11-29T11:00:00Z", evidence, needs });
  if (farmer.evidence.length !== 1 || farmer.evidence[0].id !== "e-farm") throw new Error("farmer report leaked non-visible evidence");
  if (farmer.needs.length !== 1 || farmer.needs[0].evidenceIds.join() !== "e-farm") throw new Error("hidden evidence reference leaked");
  const company = buildRoleScopedReport({ role: "company", generatedAt: "2026-11-29T11:00:00Z", evidence, needs });
  if (company.needs.length !== 0) throw new Error("need without visible evidence was exposed");
});

Deno.test("referral dispatch requires consent and human approval", () => {
  const base = { id: "ref-1", needId: "n-1", recipient: "specialist" as const, recipientId: "specialist-1" };
  if (canDispatchReferral({ ...base, consentGranted: true, humanApprovalGranted: false })) throw new Error("approval gate bypassed");
  if (canDispatchReferral({ ...base, consentGranted: false, humanApprovalGranted: true })) throw new Error("consent gate bypassed");
  if (!canDispatchReferral({ ...base, consentGranted: true, humanApprovalGranted: true })) throw new Error("valid referral rejected");
});

Deno.test("SAI refuses system-only or unreferenced outcomes", () => {
  const base = { needId: "n-1", detectedOutcome: "need_confirmed" as const, actionOutcome: "resolved" as const,
    verifiedAt: "2026-11-29T11:00:00Z", evidenceRefs: ["case-result-1"] };
  if (compareNeedWithActionOutcome({ ...base, verificationActor: "system" }).eligible) throw new Error("system-only result accepted");
  if (compareNeedWithActionOutcome({ ...base, verificationActor: "farmer", evidenceRefs: [] }).eligible) throw new Error("unreferenced result accepted");
});

Deno.test("SAI compares verified need and action outcomes independently", () => {
  const partial = compareNeedWithActionOutcome({ needId: "n-1", detectedOutcome: "need_confirmed",
    actionOutcome: "partially_resolved", verificationActor: "specialist",
    verifiedAt: "2026-11-29T11:00:00Z", evidenceRefs: ["specialist-review-1"] });
  if (!partial.eligible || partial.detectionAssessment !== "true_positive" ||
      partial.actionAssessment !== "partially_resolved") throw new Error("detection and action outcomes were not kept separate");
  const falsePositive = compareNeedWithActionOutcome({ needId: "n-2", detectedOutcome: "need_not_confirmed",
    actionOutcome: "unavailable", verificationActor: "farmer",
    verifiedAt: "2026-11-29T11:00:00Z", evidenceRefs: ["farmer-confirmation-1"] });
  if (!falsePositive.eligible || falsePositive.detectionAssessment !== "false_positive" ||
      falsePositive.actionAssessment !== "unavailable") throw new Error("false positive conflated with service availability");
});

Deno.test("report delivery respects role, level, region and privacy thresholds", () => {
  const safeAggregate = {
    principalType: "company" as const, reportKind: "regional_demand" as const,
    regionId: "region-1", isAggregated: true, aggregateSubjectCount: 8,
    containsFarmerIdentity: false, containsRawFarmRecords: false,
    formallyReferred: false, isAssignedToRecipient: false, consentGranted: false,
  };
  const companyGrant = { principalType: "company" as const, accessLevel: "regional_demand", regionIds: ["region-1"] };
  if (!canDeliverNeedReport(companyGrant, safeAggregate)) throw new Error("valid regional demand report was blocked");
  if (canDeliverNeedReport(companyGrant, { ...safeAggregate, regionId: "region-2" })) throw new Error("report escaped assigned region");
  if (canDeliverNeedReport(companyGrant, { ...safeAggregate, aggregateSubjectCount: 4 })) throw new Error("small group report could re-identify farms");
  if (canDeliverNeedReport(companyGrant, { ...safeAggregate, containsFarmerIdentity: true })) throw new Error("company report exposed farmer identity");
  if (canDeliverNeedReport(companyGrant, { ...safeAggregate, containsRawFarmRecords: true })) throw new Error("company report exposed raw farm records");
  if (canDeliverNeedReport(companyGrant, { ...safeAggregate, principalType: "organization" })) throw new Error("grant was reused across roles");
});

Deno.test("assigned case reports require formal referral, recipient assignment and consent", () => {
  const grant = { principalType: "specialist" as const, accessLevel: "assigned_cases", regionIds: [] };
  const base = {
    principalType: "specialist" as const, reportKind: "assigned_case" as const,
    isAggregated: false, aggregateSubjectCount: 1, containsFarmerIdentity: true,
    containsRawFarmRecords: true, formallyReferred: true, isAssignedToRecipient: true,
    consentGranted: true,
  };
  if (!canDeliverNeedReport(grant, base)) throw new Error("authorized assigned case was blocked");
  if (canDeliverNeedReport(grant, { ...base, consentGranted: false })) throw new Error("case report delivered without consent");
  if (canDeliverNeedReport(grant, { ...base, isAssignedToRecipient: false })) throw new Error("case report delivered to unassigned specialist");
  if (canDeliverNeedReport(grant, { ...base, formallyReferred: false })) throw new Error("case report delivered without formal referral");
});

Deno.test("organization referral reports require a real matching service request and explicit farmer sharing consent", () => {
  const valid = {
    referralId: "request-1", requestId: "request-1",
    requestOrganizationId: "org-1", recipientOrganizationId: "org-1",
    requestStatus: "accepted", farmerConsentAt: "2026-11-29T11:00:00Z",
    consentScope: { share_with_organization: true },
  };
  if (!canDeliverAuthorizedOrganizationReferral(valid)) throw new Error("valid consented organization referral was blocked");
  if (canDeliverAuthorizedOrganizationReferral({ ...valid, requestId: null })) throw new Error("nonexistent referral was accepted");
  if (canDeliverAuthorizedOrganizationReferral({ ...valid, requestOrganizationId: "org-2" })) throw new Error("referral was delivered to another organization");
  if (canDeliverAuthorizedOrganizationReferral({ ...valid, farmerConsentAt: null })) throw new Error("referral was delivered without recorded consent");
  if (canDeliverAuthorizedOrganizationReferral({ ...valid, consentScope: { farm_context: true } })) throw new Error("general context consent was mistaken for organization-sharing consent");
  if (canDeliverAuthorizedOrganizationReferral({ ...valid, requestStatus: "withdrawn" })) throw new Error("withdrawn referral was accepted");
});
