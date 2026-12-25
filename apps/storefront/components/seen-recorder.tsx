"use client";

import { useEffect } from "react";
import { SEEN_COOKIE, SEEN_COOKIE_MAX_AGE, withSeen } from "@scheniders/shared";

/** Adds the product on screen to this phone's own list of seen products,
 *  for the shelf the next page draws. The page being read does not change. */
export function SeenRecorder({ productId }: { productId: string }) {
  useEffect(() => {
    const kept = document.cookie.split("; ").find((c) => c.startsWith(`${SEEN_COOKIE}=`))?.slice(SEEN_COOKIE.length + 1);
    document.cookie = `${SEEN_COOKIE}=${withSeen(kept, productId)}; path=/; max-age=${SEEN_COOKIE_MAX_AGE}; samesite=lax`;
  }, [productId]);
  return null;
}
