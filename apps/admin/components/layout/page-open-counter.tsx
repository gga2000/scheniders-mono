"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { pageKey } from "@/lib/page-opens";
import { sendJson } from "@/lib/send-json";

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
    // A count that did not land is only a lost count: nothing on screen depends on it.
    void sendJson("/api/page-opens", { page }).catch(() => undefined);
  }, [pathname, signedIn]);

  return null;
}
