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
      comparison: "true_positive" | "false_positive" | "resolved_after_action" |
        "partially_resolved" | "unresolved_after_action" | "not_comparable";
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
  if (evidence.detectedOutcome === "unresolved" || evidence.actionOutcome === "unknown") {
    return { eligible: true, detectedOutcome: evidence.detectedOutcome, actionOutcome: evidence.actionOutcome, comparison: "not_comparable" };
  }
  if (evidence.detectedOutcome === "need_not_confirmed") {
    return { eligible: true, detectedOutcome: evidence.detectedOutcome, actionOutcome: evidence.actionOutcome, comparison: "false_positive" };
  }
  const comparison = evidence.actionOutcome === "resolved" ? "resolved_after_action"
    : evidence.actionOutcome === "partially_resolved" ? "partially_resolved"
    : evidence.actionOutcome === "not_resolved" ? "unresolved_after_action" : "not_comparable";
  return { eligible: true, detectedOutcome: evidence.detectedOutcome, actionOutcome: evidence.actionOutcome, comparison };
}
