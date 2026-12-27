import { initBotId } from "botid/client/core";
import { BOTID_ROUTE_PREFIX, CHECKOUT_BOT_PROTECTED_PATHS, ORDER_ROUTES } from "./checkout-bot-paths";

/**
 * The browser's half of the bot check on orders; the server's half is
 * checkout-bot-check.ts. Every POST that places an order waits for BotID's
 * script and carries its answer.
 */
export function startCheckoutBotCheck(): void {
  // BotID takes its script tag for a loaded script. After one failed download
  // every later order on the page would wait for an answer that never comes;
  // without the failed tag, the next try downloads the script again.
  window.addEventListener(
    "error",
    (event) => {
      const { target } = event;
      if (target instanceof HTMLScriptElement && target.src.includes(BOTID_ROUTE_PREFIX)) target.remove();
    },
    true,
  );
  initBotId({
    protect: [
      ...CHECKOUT_BOT_PROTECTED_PATHS.map((path) => ({ path, method: "POST" as const })),
      // The GET that wakes the order route when the shopper starts the form
      // (warmOrderRoute). Going through the check too, it downloads the script
      // then, and not when they press the order button.
      ...ORDER_ROUTES.map((path) => ({ path, method: "GET" as const })),
    ],
  });
}
