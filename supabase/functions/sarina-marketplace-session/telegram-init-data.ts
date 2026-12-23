export type TelegramUser = { id: number; first_name?: string; last_name?: string; username?: string };
export type VerifiedTelegramInitData = { user: TelegramUser; authDate: number; initDataHash: string };

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

/** Verify Telegram initData on the server. Never trust client-parsed user fields. */
export async function verifyTelegramInitData(
  raw: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  maxAgeSeconds = 10 * 60,
): Promise<VerifiedTelegramInitData | null> {
  if (!botToken || !raw || raw.length > 8192) return null;
  const params = new URLSearchParams(raw);
  const seen = new Set<string>();
  for (const [key] of params) {
    if (seen.has(key)) return null;
    seen.add(key);
  }

  const receivedHash = (params.get("hash") ?? "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) return null;
  const authDateRaw = params.get("auth_date") ?? "";
  if (!/^\d{1,12}$/.test(authDateRaw)) return null;
  const authDate = Number(authDateRaw);
  if (!Number.isSafeInteger(authDate) || authDate > nowSeconds + 30 || nowSeconds - authDate > maxAgeSeconds) return null;

  const rawUser = params.get("user");
  if (!rawUser) return null;
  let user: TelegramUser;
  try {
    user = JSON.parse(rawUser) as TelegramUser;
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) return null;

  const encoder = new TextEncoder();
  // Telegram specification: HMAC-SHA256(key="WebAppData", message=bot_token).
  const webAppDataKey = await crypto.subtle.importKey(
    "raw", encoder.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const secretKey = new Uint8Array(
    await crypto.subtle.sign("HMAC", webAppDataKey, encoder.encode(botToken)),
  );
  const checkString = Array.from(params.entries())
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const checkKey = await crypto.subtle.importKey(
    "raw", secretKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const calculatedHash = bytesToHex(
    new Uint8Array(await crypto.subtle.sign("HMAC", checkKey, encoder.encode(checkString))),
  );
  if (!constantTimeEqual(calculatedHash, receivedHash)) return null;

  return { user, authDate, initDataHash: await sha256Hex(checkString + "\n" + receivedHash) };
}
