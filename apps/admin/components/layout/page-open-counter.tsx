"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { adminFetch } from "@/lib/admin-fetch";
import { pageKey } from "@/lib/page-opens";

/**
 * Counts each page a signed-in staff member opens, once per arrival
 * (build plan base): a new page that nobody opens in its first two weeks
 * is fixed or folded into Merchants. Mounted once in the shell. A count
 * that fails is only a lost count, never an error on screen.
 */
export function PageOpenCounter() {
  const pathname = usePathname();
  const { user } = useAdminAuth();
  const signedIn = user !== null;

  useEffect(() => {
    if (!signedIn) return;
    const page = pageKey(pathname);
    if (page === null) return;
    void adminFetch("/api/page-opens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname, signedIn]);

  return null;
}
