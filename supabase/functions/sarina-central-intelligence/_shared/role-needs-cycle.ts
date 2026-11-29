/**
 * Pure policy helpers for role-scoped needs and SAI outcome evidence.
 * No database writes, dispatch, provider calls, or permission grants.
 * Inputs must already be authorized by server-side identity/RLS checks.
 */
export const SARINA_ROLES = ["farmer", "specialist", "company", "organization", "central_admin"] as const;
export type SarinaRole = typeof SARINA_ROLES[number];
export type EvidenceKind = "observed" | "inferred" | "confirmed";
export type NeedStatus = "detected" | "needs_confirmation" | "confirmed" | "declined" | "resolved";
export type ActionRecipient = "specialist" | "company" | "organization";
export type ActionOutcome = "resolved" | "partially_resolved" | "not_resolved" | "unavailable" | "unknown";
export type NeedOutcome = "need_confirmed" | "need_not_confirmed" | "unresolved";
export type VerificationActor = "farmer" | "specialist" | "organization" | "system";

export type NeedEvidence = {
  id: string;
  scope: "field" | "farm" | "region";
  visibility: readonly SarinaRole[];
  kind: EvidenceKind;
  source: string;
  observedAt: string;
  lastCheckedAt: string;
  confidence: number;
  summary: string;
};

export type NeedAssessment = {
  id: string;
  category: string;
  scope: "field" | "farm" | "region";
  scopeId?: string;
  severity: "low" | "medium" | "high" | "critical";
  urgency: "routine" | "soon" | "urgent";
  status: NeedStatus;
  visibility: readonly SarinaRole[];
  confidence: number;
  evidenceIds: readonly string[];
  proposedAction?: string;
};

export type RoleScopedReport = {
  role: SarinaRole;
  generatedAt: string;
  evidence: NeedEvidence[];
  needs: Array<Omit<NeedAssessment, "evidenceIds"> & { evidenceIds: string[] }>;
};

export type ActionReferral = {
  id: string;
  needId: string;
  recipient: ActionRecipient;
  recipientId: string;
  consentGranted: boolean;
  humanApprovalGranted: boolean;
};

export type SAIOutcomeEvidence = {
  needId: string;
  detectedOutcome: NeedOutcome;
  actionOutcome: ActionOutcome;
  verificationActor: VerificationActor;
  verifiedAt: string;
  evidenceRefs: readonly string[];
};

export type LearningComparison =
  | { eligible: false; reason: "UNVERIFIED_OUTCOME" | "INSUFFICIENT_EVIDENCE" }
  | {
      eligible: true;
      detectedOutcome: NeedOutcome;
      actionOutcome: ActionOutcome;
      detectionAssessment: "true_positive" | "false_positive" | "unresolved";
      actionAssessment: "resolved" | "partially_resolved" | "not_resolved" | "unavailable" | "unknown";
    };

function isConfidence(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

/** Role filtering supplements, but never replaces, server-side authorization. */
export function buildRoleScopedReport(input: {
  role: SarinaRole;
  generatedAt: string;
  evidence: readonly NeedEvidence[];
  needs: readonly NeedAssessment[];
}): RoleScopedReport {
  const visibleEvidence = input.evidence.filter((item) =>
    item.visibility.includes(input.role) &&
    isConfidence(item.confidence) &&
    item.source.trim().length > 0 &&
    item.summary.trim().length > 0
  );
  const visibleIds = new Set(visibleEvidence.map((item) => item.id));
  const needs = input.needs.flatMap((need) => {
    if (!need.visibility.includes(input.role)) return [];
    const evidenceIds = need.evidenceIds.filter((id) => visibleIds.has(id));
    if (evidenceIds.length === 0 || !isConfidence(need.confidence)) return [];
    return [{ ...need, evidenceIds }];
  });
  return { role: input.role, generatedAt: input.generatedAt, evidence: visibleEvidence, needs };
}

/** Eligibility only; this helper never performs or authorizes an actual dispatch. */
export function canDispatchReferral(referral: ActionReferral): boolean {
  return Boolean(
    referral.id.trim() && referral.needId.trim() && referral.recipientId.trim() &&
    referral.consentGranted && referral.humanApprovalGranted
  );
}

/** Only human-verified outcomes with traceable evidence are eligible for SAI learning. */
export function compareNeedWithActionOutcome(evidence: SAIOutcomeEvidence): LearningComparison {
  if (evidence.verificationActor === "system") return { eligible: false, reason: "UNVERIFIED_OUTCOME" };
  if (!evidence.evidenceRefs.length || !evidence.verifiedAt.trim() || !evidence.needId.trim()) {
    return { eligible: false, reason: "INSUFFICIENT_EVIDENCE" };
  }
  const detectionAssessment = evidence.detectedOutcome === "need_confirmed" ? "true_positive"
    : evidence.detectedOutcome === "need_not_confirmed" ? "false_positive" : "unresolved";
  return {
    eligible: true,
    detectedOutcome: evidence.detectedOutcome,
    actionOutcome: evidence.actionOutcome,
    detectionAssessment,
    actionAssessment: evidence.actionOutcome,
  };
}

export type ReportPrincipalType = "organization" | "company" | "specialist";
export type ReportKind =
  | "regional_summary"
  | "regional_operations"
  | "authorized_referral"
  | "demand_summary"
  | "regional_demand"
  | "assigned_case"
  | "regional_technical_summary";

export type ReportAccessGrant = {
  principalType: ReportPrincipalType;
  accessLevel: string;
  regionIds: readonly string[];
};

export type ReportDeliveryContext = {
  principalType: ReportPrincipalType;
  reportKind: ReportKind;
  regionId?: string;
  isAggregated: boolean;
  aggregateSubjectCount: number;
  containsFarmerIdentity: boolean;
  containsRawFarmRecords: boolean;
  formallyReferred: boolean;
  isAssignedToRecipient: boolean;
  consentGranted: boolean;
};

/**
 * Verifies the persisted institutional-service referral before an organization
 * can receive a farmer-level referral report. Consent is deliberately
 * fail-closed: the request must carry an explicit share_with_organization flag.
 */
export function canDeliverAuthorizedOrganizationReferral(input: {
  referralId: string | null;
  requestId: string | null;
  requestOrganizationId: string | null;
  recipientOrganizationId: string;
  requestStatus: string;
  farmerConsentAt: string | null;
  consentScope: unknown;
}): boolean {
  const activeStatuses = new Set([
    "submitted", "needs_information", "accepted", "in_progress",
    "forwarded_to_authority", "awaiting_official_response", "approved", "completed",
  ]);
  const scope = input.consentScope;
  const explicitSharingConsent = typeof scope === "object" && scope !== null &&
    !Array.isArray(scope) &&
    (scope as Record<string, unknown>).share_with_organization === true;
  return Boolean(
    input.referralId &&
    input.requestId === input.referralId &&
    input.requestOrganizationId === input.recipientOrganizationId &&
    activeStatuses.has(input.requestStatus) &&
    input.farmerConsentAt &&
    explicitSharingConsent
  );
}

/**
 * Final policy gate for a report recipient. Aggregate reports require at least
 * five independent subjects and must contain neither farmer identity nor raw
 * farm records. Case-level reports require a formal assignment and consent.
 */
export function canDeliverNeedReport(
  grant: ReportAccessGrant | null | undefined,
  context: ReportDeliveryContext,
): boolean {
  if (!grant || grant.principalType !== context.principalType || grant.accessLevel === "none") {
    return false;
  }

  const regionAllowed = Boolean(context.regionId && grant.regionIds.includes(context.regionId));
  const aggregateIsSafe =
    context.isAggregated &&
    Number.isInteger(context.aggregateSubjectCount) && context.aggregateSubjectCount >= 5 &&
    !context.containsFarmerIdentity &&
    !context.containsRawFarmRecords;
  const assignedAndConsented =
    context.formallyReferred &&
    context.isAssignedToRecipient &&
    context.consentGranted;

  switch (context.principalType) {
    case "organization":
      if (context.reportKind === "regional_summary") {
        return ["regional_summary", "regional_operations"].includes(grant.accessLevel) &&
          regionAllowed && aggregateIsSafe;
      }
      if (context.reportKind === "regional_operations") {
        return grant.accessLevel === "regional_operations" && regionAllowed && aggregateIsSafe;
      }
      if (context.reportKind === "authorized_referral") {
        return grant.accessLevel === "authorized_referrals" && assignedAndConsented;
      }
      return false;

    case "company":
      if (context.reportKind === "demand_summary") {
        return ["demand_summary", "regional_demand"].includes(grant.accessLevel) &&
          regionAllowed && aggregateIsSafe;
      }
      if (context.reportKind === "regional_demand") {
        return grant.accessLevel === "regional_demand" && regionAllowed && aggregateIsSafe;
      }
      return false;

    case "specialist":
      if (context.reportKind === "assigned_case") {
        return ["assigned_cases", "assigned_cases_and_regional_summary"].includes(grant.accessLevel) &&
          assignedAndConsented;
      }
      if (context.reportKind === "regional_technical_summary") {
        return ["regional_technical_summary", "assigned_cases_and_regional_summary"].includes(grant.accessLevel) &&
          regionAllowed && aggregateIsSafe;
      }
      return false;
  }
}
