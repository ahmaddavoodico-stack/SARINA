import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function makeTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%_-";
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTH_REQUIRED" });

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply(400, { ok: false, code: "INVALID_JSON" });
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { ok: false, code: "INVALID_JSON" });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !serviceKey) return reply(503, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  if (body.action === "complete") {
    if (authData.user.app_metadata?.password_change_required !== true) {
      return reply(409, { ok: false, code: "PASSWORD_CHANGE_NOT_REQUIRED" });
    }
    const { data: profile, error: profileError } = await adminClient
      .from("users").select("id").eq("auth_user_id", authData.user.id).maybeSingle();
    if (profileError || !profile) return reply(404, { ok: false, code: "USER_PROFILE_NOT_FOUND" });
    const nextMetadata = {
      ...(authData.user.app_metadata ?? {}),
      password_change_required: false,
      password_change_completed_at: new Date().toISOString(),
    };
    const { error: updateError } = await adminClient.auth.admin.updateUserById(authData.user.id, {
      app_metadata: nextMetadata,
    });
    if (updateError) return reply(503, { ok: false, code: "PASSWORD_FLAG_UPDATE_FAILED" });
    const { error: auditError } = await adminClient.from("sarina_admin_password_reset_audit").insert({
      actor_user_id: profile.id,
      target_user_id: profile.id,
      action: "temporary_password_completed",
      outcome: "success",
    });
    if (auditError) console.error("Password completion audit insert failed", auditError.message);
    return reply(200, { ok: true });
  }

  if (body.action !== "reset" || !isUuid(body.target_user_id)) {
    return reply(422, { ok: false, code: "INVALID_REQUEST" });
  }

  const { data: adminCheck, error: adminCheckError } = await userClient.rpc("is_sarina_admin");
  if (adminCheckError || adminCheck !== true) return reply(403, { ok: false, code: "ADMIN_REQUIRED" });

  const { data: actor, error: actorError } = await adminClient
    .from("users").select("id").eq("auth_user_id", authData.user.id).maybeSingle();
  if (actorError || !actor) return reply(403, { ok: false, code: "ADMIN_PROFILE_NOT_FOUND" });

  const targetId = body.target_user_id;
  if (targetId === actor.id) return reply(403, { ok: false, code: "SELF_RESET_NOT_ALLOWED" });

  const { data: target, error: targetError } = await adminClient
    .from("users").select("id,auth_user_id,email").eq("id", targetId).maybeSingle();
  if (targetError || !target || !target.auth_user_id) return reply(404, { ok: false, code: "TARGET_USER_NOT_FOUND" });

  const { data: targetRoles, error: rolesError } = await adminClient
    .from("user_roles").select("roles(code)").eq("user_id", targetId).eq("scope_type", "global").is("scope_id", null);
  if (rolesError) return reply(503, { ok: false, code: "TARGET_ROLE_CHECK_FAILED" });
  const roleCodes = (targetRoles ?? []).flatMap((row: any) =>
    Array.isArray(row.roles) ? row.roles.map((role: any) => role.code) : row.roles?.code ? [row.roles.code] : []
  );
  if (roleCodes.includes("admin")) return reply(403, { ok: false, code: "ADMIN_TARGET_NOT_ALLOWED" });

  const { data: authTarget, error: authTargetError } = await adminClient.auth.admin.getUserById(target.auth_user_id);
  if (authTargetError || !authTarget.user) return reply(404, { ok: false, code: "AUTH_TARGET_NOT_FOUND" });

  const { data: audit, error: auditStartError } = await adminClient
    .from("sarina_admin_password_reset_audit")
    .insert({
      actor_user_id: actor.id,
      target_user_id: targetId,
      action: "temporary_password_issued",
      outcome: "started",
    }).select("id").single();
  if (auditStartError || !audit) return reply(503, { ok: false, code: "AUDIT_START_FAILED" });

  const temporaryPassword = makeTemporaryPassword();
  const nextMetadata = {
    ...(authTarget.user.app_metadata ?? {}),
    password_change_required: true,
    password_change_issued_at: new Date().toISOString(),
  };
  const { error: resetError } = await adminClient.auth.admin.updateUserById(target.auth_user_id, {
    password: temporaryPassword,
    app_metadata: nextMetadata,
  });
  if (resetError) {
    await adminClient.from("sarina_admin_password_reset_audit").update({ outcome: "failed" }).eq("id", audit.id);
    return reply(503, { ok: false, code: "AUTH_PASSWORD_RESET_FAILED" });
  }
  const { error: auditFinishError } = await adminClient.from("sarina_admin_password_reset_audit")
    .update({ outcome: "success" }).eq("id", audit.id);
  if (auditFinishError) console.error("Password reset audit completion failed", auditFinishError.message);

  return reply(200, {
    ok: true,
    temporary_password: temporaryPassword,
    target_email: target.email,
    audit_recorded: !auditFinishError,
  });
});
