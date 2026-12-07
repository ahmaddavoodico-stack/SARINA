/**
 * Sync repository intercropping JSON into the Supabase runtime projection.
 *
 * Safe by default: validates and previews only. Pass --apply to upsert DRAFT
 * records. This script never publishes or approves a relation.
 *
 * Required only for an operator-run import after the runtime migration is
 * deliberately applied: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const FILES = [
  "knowledge/intercropping/date-palm-banana.draft.json",
  "knowledge/intercropping/date-palm-clover.draft.json",
];

type DraftRelation = {
  schema_version: string;
  id: string;
  status: string;
  primary_crop_id: string;
  companion_plant_id: string;
  review: { review_state: string };
  provenance: { sources: unknown[] };
};

function assertDraftRelation(value: unknown, file: string): asserts value is DraftRelation {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(file + ": expected a JSON object");
  }
  const item = value as Record<string, unknown>;
  const review = item.review as Record<string, unknown> | undefined;
  const provenance = item.provenance as Record<string, unknown> | undefined;
  if (item.schema_version !== "1.0.0" ||
      typeof item.id !== "string" ||
      item.status !== "draft" ||
      typeof item.primary_crop_id !== "string" ||
      typeof item.companion_plant_id !== "string" ||
      review?.review_state !== "not_reviewed" ||
      !Array.isArray(provenance?.sources) ||
      provenance.sources.length === 0) {
    throw new Error(file + ": only complete, not-reviewed draft relations can be imported");
  }
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const apply = Deno.args.includes("--apply");
const rows = [];
for (const file of FILES) {
  const raw = await Deno.readTextFile(file);
  const parsed: unknown = JSON.parse(raw);
  assertDraftRelation(parsed, file);
  rows.push({
    relation_slug: parsed.id,
    primary_crop_id: parsed.primary_crop_id,
    companion_plant_id: parsed.companion_plant_id,
    status: "draft",
    schema_version: parsed.schema_version,
    source_file: file,
    content_sha256: await sha256(raw),
    relation_payload: parsed,
    review_state: "not_reviewed",
    approved_by: null,
    approved_at: null,
    approval_role: null,
    published_at: null,
  });
}

if (!apply) {
  console.log(JSON.stringify({
    mode: "dry_run",
    validated_relations: rows.map((row) => row.relation_slug),
    note: "No database write occurred. Pass --apply only after the migration is intentionally applied.",
  }, null, 2));
} else {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existing, error: lookupError } = await client
    .from("sarina_agri_intercropping_relations")
    .select("relation_slug,status")
    .in("relation_slug", rows.map((row) => row.relation_slug));
  if (lookupError) throw new Error("Existing relation status check failed: " + lookupError.message);
  const protectedRows = (existing ?? []).filter((row) => row.status !== "draft");
  if (protectedRows.length) {
    throw new Error("Refusing to overwrite reviewed/non-draft relations: " +
      protectedRows.map((row) => row.relation_slug + " (" + row.status + ")").join(", "));
  }

  const { data, error } = await client
    .from("sarina_agri_intercropping_relations")
    .upsert(rows, { onConflict: "relation_slug" })
    .select("relation_slug,status");
  if (error) throw new Error("Intercropping catalog sync failed: " + error.message);
  console.log(JSON.stringify({
    mode: "apply_drafts_only",
    imported: data?.length ?? 0,
    rows: data ?? [],
    published: 0,
  }, null, 2));
}
