"use client";
// Silently measures this page load on the shopper's own phone and sends it
// once: three waits and whether they tapped too early. No visitor, link or
// store goes with it, and the server keeps only daily counts
// (store_speed_daily). Only the first page of a visit is a real load; moving
// between store pages after that is not measured.
import { useEffect } from "react";
import "@scheniders/sections/helpers/early-form";
import type { SpeedPage } from "@/lib/store-speed";

/** Late enough for the biggest picture on a slow link, early enough that most
 *  shoppers are still there. */
const SEND_AFTER_MS = 10_000;

let measured = false;

export function SpeedBeacon({ page }: { page: SpeedPage }) {
  useEffect(() => {
    // A page opened in a background tab waits for its tab, not for the network.
    if (measured || document.visibilityState !== "visible") return;
    measured = true;
    const pageAlive = performance.now();
    let mainView = 0;
    let observer: PerformanceObserver | undefined;
    if (PerformanceObserver.supportedEntryTypes?.includes("largest-contentful-paint")) {
      observer = new PerformanceObserver((list) => {
        mainView = list.getEntries().at(-1)?.startTime ?? mainView;
      });
      observer.observe({ type: "largest-contentful-paint", buffered: true });
    }

    const send = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
      observer?.disconnect();
      const early = window.__earlyForm;
      const firstView = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
      void fetch("/api/speed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          page,
          ready: early?.aliveAt ?? pageAlive,
          early_tap: early?.early === true,
          ...(firstView ? { first_view: firstView } : {}),
          ...(mainView ? { main_view: mainView } : {}),
        }),
        keepalive: true,
      }).catch((error: unknown) => {
        // One load goes uncounted; the shopper never needs to know.
        console.warn("[speed-beacon] not sent", error);
      });
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") send();
    };
    // Not cancelled when the shopper moves to another store page: the numbers
    // belong to the page load, which has already happened.
    const timer = setTimeout(send, Math.max(0, SEND_AFTER_MS - pageAlive));
    document.addEventListener("visibilitychange", onHide);
  }, [page]);
  return null;
}
