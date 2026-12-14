import {
  cleanGatewayText,
  constantTimeSecretMatch,
  createOpaqueSessionToken,
  hashSessionToken,
  isValidIdempotencyKey,
  sanitizeSalesAttribution,
} from "./sales-gateway-security.ts";

Deno.test("creates high-entropy opaque session tokens and stores only a digest", async () => {
  const first = createOpaqueSessionToken();
  const second = createOpaqueSessionToken();
  if (!/^[0-9a-f]{64}$/.test(first)) throw new Error("Unexpected token format");
  if (first === second) throw new Error("Tokens should be unique");
  const digest = await hashSessionToken(first);
  if (!/^[0-9a-f]{64}$/.test(digest) || digest === first) {
    throw new Error("Token digest is not a distinct SHA-256 hex value");
  }
});

Deno.test("sanitizes campaign attribution to an allowlist", () => {
  const value = sanitizeSalesAttribution({
    source: "bale",
    campaign: "winter dates",
    contact_phone: "+989000000000",
    referrer_url: "https://example.com/private?email=x",
    referrer_host: "shop.example",
  });
  if (value.source !== "bale" || value.referrer_host !== "shop.example") {
    throw new Error("Allowed attribution fields were lost");
  }
  if ("contact_phone" in value || "referrer_url" in value) {
    throw new Error("Sensitive or unapproved attribution fields were retained");
  }
});

Deno.test("validates idempotency keys and normalizes bounded text", () => {
  if (!isValidIdempotencyKey("web:request-0001")) throw new Error("Valid key rejected");
  if (isValidIdempotencyKey("x")) throw new Error("Short key accepted");
  if (isValidIdempotencyKey("contains spaces")) throw new Error("Unsafe key accepted");
  if (cleanGatewayText("  hello   world  ", 20) !== "hello world") {
    throw new Error("Text normalization failed");
  }
});

Deno.test("compares ingress secrets without a direct string comparison", async () => {
  if (!await constantTimeSecretMatch("secret-value", "secret-value")) {
    throw new Error("Matching secrets rejected");
  }
  if (await constantTimeSecretMatch("secret-value", "different-value")) {
    throw new Error("Mismatched secrets accepted");
  }
  if (await constantTimeSecretMatch("", "secret-value")) {
    throw new Error("Empty secret accepted");
  }
});
