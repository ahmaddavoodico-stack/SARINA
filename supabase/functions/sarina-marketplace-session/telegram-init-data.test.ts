import { verifyTelegramInitData } from "./telegram-init-data.ts";

const botToken = "5768337691:AAH5YkoiEuPk8-FZa32hStHTqXiLPtAEhx8";
const validInitData = "query_id=AAHdF6IQAAAAAN0XohDhrOrc&user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Vladislav%22%2C%22last_name%22%3A%22Kibenko%22%2C%22username%22%3A%22vdkfrost%22%2C%22language_code%22%3A%22ru%22%2C%22is_premium%22%3Atrue%7D&auth_date=1662771648&hash=c501b71e775f74ce10e377dea85a7ea24ecd640b223ea86dfe453e0eaed2e2b2";

Deno.test("accepts Telegram's documented valid HMAC sample", async () => {
  const result = await verifyTelegramInitData(validInitData, botToken, 1662771650);
  if (!result || result.user.id !== 279058397) throw new Error("valid sample was rejected");
});

Deno.test("rejects a modified signed payload", async () => {
  const changed = validInitData.replace("Vladislav", "Attacker");
  const result = await verifyTelegramInitData(changed, botToken, 1662771650);
  if (result !== null) throw new Error("modified payload was accepted");
});

Deno.test("rejects stale initialization data", async () => {
  const result = await verifyTelegramInitData(validInitData, botToken, 1662772250);
  if (result !== null) throw new Error("stale initData was accepted");
});

Deno.test("rejects duplicate parameters", async () => {
  const duplicated = validInitData + "&auth_date=1662771648";
  const result = await verifyTelegramInitData(duplicated, botToken, 1662771650);
  if (result !== null) throw new Error("duplicate parameter was accepted");
});
