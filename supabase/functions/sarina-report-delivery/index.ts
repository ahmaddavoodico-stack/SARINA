import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { canDeliverNeedReport, type ReportPrincipalType, type ReportKind } from "../sarina-central-intelligence/_shared/role-needs-cycle.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTH_REQUIRED" });

  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  const reportId = typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>).report_id : null;
  if (!isUuid(reportId)) return reply(422, { ok: false, code: "INVALID_REPORT_ID" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return reply(503, { ok: false, code: "REPORT_DELIVERY_NOT_CONFIGURED" });
  }

  const callerClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Resolve the SARINA user identity from the verified Auth subject. Never
  // accept recipient IDs, roles, access levels, or report metadata from body.
  const { data: sarinaUser, error: userError } = await serviceClient
    .from("users").select("id").eq("auth_user_id", authData.user.id).maybeSingle();
  if (userError || !sarinaUser) return reply(403, { ok: false, code: "RECIPIENT_NOT_REGISTERED" });

  const { data: report, error: reportError } = await serviceClient
    .from("sarina_need_reports").select("*")
    .eq("id", reportId).eq("is_active", true).maybeSingle();
  if (reportError) {
    console.error("SCI report lookup failed", reportError);
    return reply(503, { ok: false, code: "REPORT_STORE_UNAVAILABLE" });
  }
  if (!report) return reply(404, { ok: false, code: "REPORT_NOT_FOUND" });

  const principalType = report.recipient_type as ReportPrincipalType;
  const reportKind = report.report_kind as ReportKind;
  let entityIsActive = false;

  if (principalType === "specialist") {
    const { data: profile, error } = await serviceClient
      .from("expert_profiles").select("id,verification_status")
      .eq("id", report.recipient_entity_id).eq("user_id", sarinaUser.id).maybeSingle();
    entityIsActive = !error && profile?.verification_status === "verified";
  } else {
    const { data: organization, error: organizationError } = await serviceClient
      .from("organizations").select("id,status,organization_type")
      .eq("id", report.recipient_entity_id).maybeSingle();
    const commercialTypes = ["company", "supplier", "buyer"];
    const typeMatches = principalType === "company"
      ? commercialTypes.includes(organization?.organization_type ?? "")
      : !commercialTypes.includes(organization?.organization_type ?? "");
    if (!organizationError && organization?.status === "verified" && typeMatches) {
      const { data: membership, error: membershipError } = await serviceClient
        .from("organization_members").select("organization_id")
        .eq("organization_id", organization.id).eq("user_id", sarinaUser.id)
        .eq("membership_role", "owner").eq("status", "active").maybeSingle();
      entityIsActive = !membershipError && Boolean(membership);
    }
  }

  let caseReferralAuthorized = true;
  if (principalType === "specialist" && reportKind === "assigned_case") {
    const { data: caseRequest, error: caseRequestError } = await serviceClient
      .from("expert_requests")
      .select("id,assigned_expert_profile_id,consent_at,consent_scope,referral_source,status")
      .eq("id", report.case_request_id).maybeSingle();
    if (caseRequestError) return reply(503, { ok: false, code: "CASE_AUTHORIZATION_UNAVAILABLE" });
    caseReferralAuthorized = Boolean(
      caseRequest &&
      caseRequest.assigned_expert_profile_id === report.recipient_entity_id &&
      caseRequest.consent_at &&
      caseRequest.consent_scope?.expert_consultation === true &&
      ["assigned", "in_progress", "waiting_user", "resolved", "closed"].includes(caseRequest.status)
    );
  }

  let grant: { principalType: ReportPrincipalType; accessLevel: string; regionIds: string[] } | null = null;
  if (entityIsActive) {
    const entityColumn = principalType === "specialist" ? "expert_profile_id" : "organization_id";
    const { data: grantRow, error: grantError } = await serviceClient
      .from("sarina_report_access_grants")
      .select("id,principal_type,access_level")
      .eq("principal_user_id", sarinaUser.id)
      .eq("principal_type", principalType)
      .eq(entityColumn, report.recipient_entity_id)
      .maybeSingle();
    if (grantError) {
      console.error("SCI report grant lookup failed", grantError);
      return reply(503, { ok: false, code: "REPORT_ACCESS_POLICY_UNAVAILABLE" });
    }
    if (grantRow) {
      const { data: regionRows, error: regionError } = await serviceClient
        .from("sarina_report_access_regions").select("region_id").eq("grant_id", grantRow.id);
      if (regionError) return reply(503, { ok: false, code: "REPORT_ACCESS_POLICY_UNAVAILABLE" });
      grant = {
        principalType: grantRow.principal_type as ReportPrincipalType,
        accessLevel: grantRow.access_level,
        regionIds: (regionRows ?? []).map((row) => row.region_id),
      };
    }
  }

  const recipientMatches = !report.recipient_user_id || report.recipient_user_id === sarinaUser.id;
  const context = {
    principalType,
    reportKind,
    regionId: report.region_id ?? undefined,
    isAggregated: report.is_aggregated === true,
    aggregateSubjectCount: report.aggregate_subject_count,
    containsFarmerIdentity: report.contains_farmer_identity === true,
    containsRawFarmRecords: report.contains_raw_farm_records === true,
    formallyReferred: report.formally_referred === true && caseReferralAuthorized,
    isAssignedToRecipient: report.is_assigned_to_recipient === true && recipientMatches && caseReferralAuthorized,
    consentGranted: report.consent_granted === true && caseReferralAuthorized,
  };
  const allowed = entityIsActive && recipientMatches && canDeliverNeedReport(grant, context);
  const reasonCode = !entityIsActive ? "RECIPIENT_ENTITY_INACTIVE"
    : !recipientMatches ? "REPORT_RECIPIENT_MISMATCH"
    : !caseReferralAuthorized ? "CASE_REFERRAL_OR_CONSENT_INVALID"
    : !grant ? "NO_ACTIVE_ADMIN_GRANT"
    : !allowed ? "REPORT_POLICY_DENIED"
    : "AUTHORIZED";

  const { error: auditError } = await serviceClient.from("sarina_need_report_deliveries").insert({
    report_id: report.id,
    recipient_user_id: sarinaUser.id,
    recipient_type: principalType,
    decision: allowed ? "allowed" : "denied",
    reason_code: reasonCode,
  });
  if (auditError) {
    console.error("SCI report delivery audit failed", auditError);
    return reply(503, { ok: false, code: "REPORT_AUDIT_UNAVAILABLE" });
  }

  if (!allowed) return reply(403, { ok: false, code: "REPORT_ACCESS_DENIED" });
  return reply(200, {
    ok: true,
    report: {
      id: report.id,
      kind: report.report_kind,
      region_id: report.region_id,
      generated_at: report.generated_at,
      payload: report.payload,
    },
    delivery: "authorized_and_audited",
  });
});
