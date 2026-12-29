import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../../apps/public-site/public/telegram-market/index.html", import.meta.url), "utf8");
const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((script) => script.trim().length > 0);

test("Telegram market inline scripts are syntactically valid", () => {
  if (inlineScripts.length === 0) throw new Error("No inline Telegram market script found");
  inlineScripts.forEach((script, index) => {
    try {
      new Script(script, { filename: "telegram-market-inline-" + index + ".js" });
    } catch (error) {
      throw new Error("Telegram market inline script " + index + " failed syntax validation: " + String(error));
    }
  });
});
