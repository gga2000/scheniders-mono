"use client";

import { useEffect } from "react";

/** Counts this phone's look at a sold piece; many phones on one code mean it was copied. */
export function PieceChecked({ tenantId, code }: { tenantId: string; code: string }) {
  useEffect(() => {
    void fetch("/api/piece-check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant_id: tenantId, code }),
      keepalive: true,
    }).catch((error: unknown) => {
      // One look goes uncounted; the buyer already has the answer.
      console.warn("[piece-check] look not sent", error);
    });
  }, [tenantId, code]);
  return null;
}
