"use client";

import { useEffect, useState } from "react";
import { CREDIT_COOKIE, creditCodeFromCookie, normalizeIraqiMobile } from "@scheniders/shared";

/**
 * The sorry credit the shop left on this shopper's number, for a browser that
 * opened the link the shop sent (/c/<code>). Everyone else sends no request
 * and sees nothing here; their credit still comes off when the order is
 * placed (submitCheckout).
 */
export interface SorryCredit {
  /** Comes off this order: the number typed is the one it waits on. */
  applies: number;
  /** Waiting, but the number typed so far is not the one it waits on. */
  waiting: number;
}

const NONE: SorryCredit = { applies: 0, waiting: 0 };

function holdsCreditLink(tenantId: string): boolean {
  const cookie = document.cookie.split("; ").find((c) => c.startsWith(`${CREDIT_COOKIE}=`));
  return creditCodeFromCookie(tenantId, cookie?.slice(CREDIT_COOKIE.length + 1)) !== null;
}

/** Null when there is no answer: offline, asked too often, or the store is busy. */
async function fetchSorryCredit(tenantId: string, phone: string | null, signal: AbortSignal): Promise<SorryCredit | null> {
  try {
    const res = await fetch("/api/credit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant_id: tenantId, ...(phone ? { phone } : {}) }),
      signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { left?: unknown; samePhone?: unknown } | null;
    const left = typeof body?.left === "number" && body.left > 0 ? body.left : 0;
    return body?.samePhone === true ? { applies: left, waiting: 0 } : { applies: 0, waiting: left };
  } catch {
    // Offline, or stopped because the number changed: say nothing.
    return null;
  }
}

export function useSorryCredit(tenantId: string, typedPhone: string): SorryCredit {
  const phone = normalizeIraqiMobile(typedPhone);
  const key = `${tenantId}|${phone ?? ""}`;
  const [answer, setAnswer] = useState<{ key: string; credit: SorryCredit }>({ key: "", credit: NONE });

  useEffect(() => {
    if (!holdsCreditLink(tenantId)) return;
    const controller = new AbortController();
    const handle = setTimeout(() => {
      void fetchSorryCredit(tenantId, phone, controller.signal).then((credit) => {
        if (credit && !controller.signal.aborted) setAnswer({ key, credit });
      });
    }, 300);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [key, tenantId, phone]);

  if (answer.key === key) return answer.credit;
  // While the new number is being asked about, nothing is promised for it.
  const known = answer.credit.applies + answer.credit.waiting;
  return known > 0 ? { applies: 0, waiting: known } : NONE;
}
