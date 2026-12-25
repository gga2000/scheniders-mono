"use client";

// The time on the screens in these photos: the shopper's own, and nothing
// until the page is in their browser.

import { useEffect, useState } from "react";

export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const read = () => setNow(new Date());
    read();
    const every = window.setInterval(read, 20_000);
    return () => clearInterval(every);
  }, []);
  return now;
}

/** «9:05». */
export const clock = (now: Date | null) => (now ? `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}` : "");
