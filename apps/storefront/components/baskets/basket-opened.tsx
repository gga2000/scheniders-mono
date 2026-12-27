"use client";

import { useEffect } from "react";

/** Long enough to be the customer looking at it, not a tap closed again. */
const LOOKED_MS = 1000;

/** Tells the shop's team that the customer opened the basket they sent («فتحها» in their list). Draws nothing. */
export function BasketOpened({ tenantId, code }: { tenantId: string; code: string }) {
  useEffect(() => {
    // Only Fermi may frame a shop: that is the team, not the customer.
    if (window.self !== window.top) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(tell, LOOKED_MS);
    };
    const stop = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
    };
    const tell = () => {
      stop();
      fetch("/api/basket/opened", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenant_id: tenantId, code }),
        keepalive: true,
      }).catch((error: unknown) => {
        // The basket works without it: the team only reads «ما فتحها» a little longer.
        console.warn("[basket-opened] send failed", error);
      });
    };
    document.addEventListener("visibilitychange", look);
    look();
    return stop;
  }, [tenantId, code]);
  return null;
}
