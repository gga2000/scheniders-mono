"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { OFFERS_CHANGED_EVENT } from "@scheniders/sections/helpers/offer-basket";
import { removeStoreCode } from "@scheniders/sections/helpers/store-code";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OfferStrip } from "@/lib/offer-strip";

/**
 * «خصم سارة مفعّل»: one line above the store for the shopper who came with a
 * code or an ad's link. Mounted on every page even without one, because it is
 * also what reads the page again when the shopper's offers change (a code
 * typed or taken off, an offer that ran out at the checkout).
 */
export function OfferKeyStrip({ strip }: { strip: OfferStrip | null }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    const refresh = (): void => startRefresh(() => router.refresh());
    window.addEventListener(OFFERS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(OFFERS_CHANGED_EVENT, refresh);
  }, [router]);

  if (!strip) return null;
  const on = strip.tone === "on";
  return (
    <div
      data-offer-strip={strip.tone}
      role="status"
      className="flex min-h-11 items-center justify-center gap-2 px-12 py-1.5 text-center text-sm relative"
      style={
        on
          ? { background: "var(--bk-accent, #ffd84a)", color: "var(--bk-on-accent, #1a1a1a)" }
          : { background: "var(--bk-surface-alt, #f1ece4)", color: "var(--bk-ink, #1a1a1a)" }
      }
    >
      {/* The direction comes from the shop's language: the icon's name is Latin
          text, so dir="auto" turned «خصم 10%» around. */}
      <p className={cn("min-w-0 leading-snug", strip.rtl && "[direction:rtl]")}>
        <span className="inline-flex items-center gap-1.5 font-bold">
          {on && <MaterialIcon name="check_circle" className="text-lg" />}
          {strip.title}
        </span>
        {strip.detail && <span className="block text-[13px]">{strip.detail}</span>}
      </p>
      <button
        type="button"
        aria-label={strip.remove}
        disabled={removing || refreshing}
        onClick={() => {
          setRemoving(true);
          void removeStoreCode().finally(() => setRemoving(false));
        }}
        className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center disabled:opacity-50"
      >
        <MaterialIcon name="close" className="text-xl" />
      </button>
    </div>
  );
}
