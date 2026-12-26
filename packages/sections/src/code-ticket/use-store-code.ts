"use client";

import { useEffect, useState } from "react";
import { computeDiscount, type DiscountCode, type OfferKey } from "@scheniders/shared";
import { useCart } from "../helpers/cart-store";
import { codeOfferOn, liveOffersOf } from "../helpers/offer-basket";
import { applyStoreCode, removeStoreCode } from "../helpers/store-code";
import type { SectionTenant } from "../types";

/** Longer than this and the page will not come back with the code's offer. */
const PAGE_COMES_WITHIN_MS = 6000;

export interface StoreCode {
  /** The code that is on, as the shop wrote it. */
  on: string | null;
  /** It is the shop's coupon, kept with the cart… */
  coupon: DiscountCode | null;
  /** …or the key to an offer, kept by the server. */
  key: OfferKey | null;
  typed: string;
  type: (text: string) => void;
  /** The server's answer to what is typed. "yes" stands until the page has read the code's offer. */
  answer: "none" | "yes" | "no";
  busy: boolean;
  apply: () => Promise<void>;
  remove: () => Promise<void>;
}

/** The shopper's code in the cart: the one that is on, or the one being typed. */
export function useStoreCode(tenant: Pick<SectionTenant, "id" | "live_offers">, subtotal: number): StoreCode {
  const setCoupon = useCart((s) => s.setCoupon);
  const stored = useCart((s) => s.coupon);
  // While the offer the shopper's own code opens is on, an older typed code
  // steps aside: the two never add up, and the checkout holds the same rule.
  const key = codeOfferOn(tenant) ? (liveOffersOf(tenant)?.key ?? null) : null;
  const coupon = key ? null : stored;
  const on = key?.code ?? coupon?.code ?? null;

  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState<StoreCode["answer"]>("none");
  const [busy, setBusy] = useState(false);
  if (on !== null && (typed !== "" || answer !== "none")) {
    setTyped("");
    setAnswer("none");
    setBusy(false);
  }

  const waitsForPage = answer === "yes" && busy;
  useEffect(() => {
    if (!waitsForPage) return;
    const late = window.setTimeout(() => setBusy(false), PAGE_COMES_WITHIN_MS);
    return () => window.clearTimeout(late);
  }, [waitsForPage]);

  return {
    on,
    coupon,
    key,
    typed,
    type: (text) => {
      setTyped(text);
      setAnswer("none");
      setBusy(false);
    },
    answer,
    busy,
    apply: async () => {
      const code = typed.trim();
      if (!code || busy) return;
      setBusy(true);
      setAnswer("none");
      // The store's codes are not in the page: ask the server about this one.
      const said = await applyStoreCode(tenant.id, code);
      if (said.kind === "key") {
        setAnswer("yes");
        return;
      }
      setBusy(false);
      const coupon = said.kind === "coupon" ? said.discount : null;
      // A basket that is still too small is no fault of the code: its ticket says from where it counts.
      if (coupon && (subtotal < (coupon.min_subtotal_iqd ?? 0) || computeDiscount(subtotal, code, [coupon]))) setCoupon(coupon);
      else setAnswer("no");
    },
    remove: async () => {
      setCoupon(null);
      if (!key) return;
      setBusy(true);
      await removeStoreCode();
      setBusy(false);
    },
  };
}
