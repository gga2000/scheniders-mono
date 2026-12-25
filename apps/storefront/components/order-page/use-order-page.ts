"use client";

import { useCallback, useEffect, useState } from "react";
import type { OrderPageAction } from "@/lib/order-page-actions";
import type { OrderPageData, OrderPageError, PickerProduct } from "@/lib/order-page-view";

const KNOWN: ReadonlySet<string> = new Set<OrderPageError>(["invalid", "phone", "closed", "changed", "sold_out", "limit", "rate", "gone", "server"]);
const errorOf = (body: unknown): OrderPageError => {
  const code = typeof body === "object" && body !== null ? (body as { error?: unknown }).error : null;
  return typeof code === "string" && KNOWN.has(code) ? (code as OrderPageError) : "server";
};

/** How often an open page asks again while someone looks at it. */
const REFRESH_MS = 60_000;

/** The page's data and its one way to change it: every change answers with
 *  the order as it now stands. */
export function useOrderPage(tenantId: string, initial: OrderPageData, paused: boolean) {
  const [data, setData] = useState(initial);

  // The parcel moves and the shop answers while the page is open: read it
  // again on coming back to it and every minute it is in view. Never under an
  // open sheet, whose choices belong to the order as it was opened.
  useEffect(() => {
    if (paused) return;
    const stop = new AbortController();
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/my-order?tenant_id=${tenantId}`, { signal: stop.signal });
        if (res.ok) setData((await res.json()) as OrderPageData);
      } catch {
        // Offline or left the page: what is shown stays, the next turn asks again.
      }
    };
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const onShow = () => void refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stop.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [tenantId, paused]);

  const run = useCallback(
    async (orderId: string, action: OrderPageAction): Promise<OrderPageError | null> => {
      try {
        const res = await fetch("/api/my-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenant_id: tenantId, order_id: orderId, ...action }),
        });
        const body: unknown = await res.json();
        if (res.ok) {
          setData(body as OrderPageData);
          return null;
        }
        const error = errorOf(body);
        // The order moved under the page: show it as it is before a new try.
        if (error === "changed" || error === "closed") {
          const fresh = await fetch(`/api/my-order?tenant_id=${tenantId}`);
          if (fresh.ok) setData((await fresh.json()) as OrderPageData);
        }
        return error;
      } catch {
        // Offline or cut off mid-answer: nothing the shopper typed is wrong.
        return "server";
      }
    },
    [tenantId],
  );

  return { data, run };
}

export async function fetchPicker(tenantId: string, productId?: string): Promise<PickerProduct[] | null> {
  try {
    const res = await fetch(`/api/my-order/products?tenant_id=${tenantId}${productId ? `&product=${productId}` : ""}`);
    return res.ok ? ((await res.json()) as { products: PickerProduct[] }).products : null;
  } catch {
    return null;
  }
}
