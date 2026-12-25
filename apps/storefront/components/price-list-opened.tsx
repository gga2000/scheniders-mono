"use client";

import { useEffect } from "react";
import { baghdadDate } from "@scheniders/shared";

/** Whether this phone already opened the list today; a browser that keeps nothing cannot tell, so it counts each time. */
function openedToday(code: string): boolean {
  const key = `price-list-opened:${code}`;
  const today = baghdadDate(Date.now());
  try {
    if (window.localStorage.getItem(key) === today) return true;
    window.localStorage.setItem(key, today);
  } catch {
    // Storage is switched off (some in-app browsers): the list must still open.
  }
  return false;
}

/** Tells the shop its link was opened: once a day for each phone. */
export function PriceListOpened({ tenantId, code }: { tenantId: string; code: string }) {
  useEffect(() => {
    if (openedToday(code)) return;
    void fetch("/api/price-list/open", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant_id: tenantId, code }),
      keepalive: true,
    }).catch((error: unknown) => {
      // One opening goes uncounted; the customer never needs to know.
      console.warn("[price-list] opening not sent", error);
    });
  }, [tenantId, code]);
  return null;
}
