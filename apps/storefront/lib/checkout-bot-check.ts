import { checkBotId } from "botid/server";

/**
 * `monitor` only logs a bot verdict (used to measure false positives before
 * enforcing); anything else, including unset, refuses the order.
 */
export function checkoutBotMode(): "enforce" | "monitor" {
  return process.env.STOREFRONT_BOTID_MODE === "monitor" ? "monitor" : "enforce";
}

/** How long an order waits for the bot service. */
export const BOT_CHECK_TIMEOUT_MS = 3_000;

/**
 * The bot service's verdict, or null when it is down or too slow. Then the
 * order goes on and the outage is logged, as for the rate limiter
 * (checkout-rate-limit.ts): refusing would stop every store's sales.
 */
async function verdictInTime(tenantId: string): Promise<Awaited<ReturnType<typeof checkBotId>> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      checkBotId(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer in ${BOT_CHECK_TIMEOUT_MS} ms`)), BOT_CHECK_TIMEOUT_MS);
      }),
    ]);
  } catch (error: unknown) {
    console.error("[checkout] bot check did not answer, the order goes on", { tenantId, error });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * True when this checkout request should be refused as automated. Fake COD
 * orders cost the store a WhatsApp send and a courier trip each, so scripted
 * submissions are stopped before any order work starts. Outside Vercel
 * production BotID answers "human", so local runs and tests are unaffected.
 */
export async function checkoutIsBot(tenantId: string): Promise<boolean> {
  const verdict = await verdictInTime(tenantId);
  if (!verdict?.isBot) return false;
  const mode = checkoutBotMode();
  console.warn("[checkout] BotID bot verdict", { tenantId, mode, verifiedBot: verdict.isVerifiedBot });
  return mode === "enforce";
}
