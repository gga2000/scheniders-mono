"use client";

// «عندك كود؟» on the order form: a quiet line that opens into one field.
// Shown only when the shop has a running code (`live_offers.takesCodes`) and
// the shopper has none on. The strip above the page says what a code gives
// (apps/storefront offer-key-strip), so this only says whether it worked.
// With it, the orders left on the product's offer, when the merchant shows
// that number.

import { useId, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { codeOfferOn, offerLeft, type OfferTenant } from "./offer-basket";
import type { SectionTenant } from "../types";
import { MaterialIcon } from "./primitives";
import { readsRtl } from "./reading";
import { applyStoreCode } from "./store-code";
import { useCart } from "./cart-store";
import { cn } from "./utils";

const STRINGS = {
  ask: { en: "Have a code?", ar: "عندك كود؟", ku: "کۆدت هەیە؟" },
  label: { en: "Code", ar: "الكود", ku: "کۆد" },
  apply: { en: "Apply", ar: "تطبيق", ku: "جێبەجێکردن" },
  wrong: { en: "Code not valid", ar: "الكود مو صحيح", ku: "کۆدەکە دروست نییە" },
  cart: {
    en: "This code works from the cart",
    ar: "هذا الكود ينحسب من السلة، ضيف المنتج للسلة",
    ku: "ئەم کۆدە لە سەبەتەوە کار دەکات",
  },
  left: { en: "{n} left at this price", ar: "باقي {n} بهذا العرض", ku: "{n} ماوە بەم ئۆفەرە" },
} as const;

const takesCode = (tenant: OfferTenant): boolean =>
  tenant?.live_offers?.takesCodes === true && !codeOfferOn(tenant);

/** Whether this product's form has anything to show here. */
export const hasStoreCodeEntry = (tenant: OfferTenant, productId: string): boolean =>
  takesCode(tenant) || offerLeft(tenant, productId) !== null;

export function StoreCodeEntry({ tenant, productId, locale }: { tenant: Pick<SectionTenant, "id" | "live_offers">; productId: string; locale: LocaleCode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "wrong" | "cart">("idle");
  const setCoupon = useCart((st) => st.setCoupon);
  const takes = takesCode(tenant);
  const left = offerLeft(tenant, productId);
  const say = (k: keyof typeof STRINGS) => STRINGS[k][locale];
  const rtl = readsRtl(locale);
  if (!takes && left === null) return null;

  const apply = async (): Promise<void> => {
    const typed = code.trim();
    if (!typed || state === "busy") return;
    setState("busy");
    const answer = await applyStoreCode(tenant.id, typed);
    if (answer.kind === "coupon") setCoupon(answer.discount);
    setState(answer.kind === "key" ? "idle" : answer.kind === "coupon" ? "cart" : "wrong");
  };

  return (
    <div className="space-y-2" data-store-code>
      {left !== null && (
        <p data-offer-left className={cn("flex items-center gap-1.5 font-body text-sm font-bold text-bk-ink", rtl && "flex-row-reverse")}>
          <MaterialIcon name="local_offer" className="text-lg" />
          {say("left").replace("{n}", String(left))}
        </p>
      )}
      {takes &&
        (open ? (
          <div className="space-y-1">
            <label htmlFor={id} className="sr-only">
              {say("label")}
            </label>
            <div className={cn("flex gap-2", rtl && "flex-row-reverse")}>
              <input
                id={id}
                type="text"
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={40}
                autoFocus
                value={code}
                placeholder={say("label")}
                onChange={(e) => {
                  setCode(e.target.value);
                  setState("idle");
                }}
                onKeyDown={(e) => {
                  // The field sits inside the order form: Enter applies the
                  // code, it never sends the order.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  void apply();
                }}
                aria-invalid={state === "wrong" || undefined}
                aria-describedby={state === "wrong" || state === "cart" ? `${id}-status` : undefined}
                className="min-h-11 min-w-0 flex-1 rounded-bk-input border border-bk-divider bg-bk-surface-alt px-3 font-body text-base text-bk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
              />
              <button
                type="button"
                onClick={() => void apply()}
                disabled={state === "busy"}
                className="min-h-11 shrink-0 rounded-bk-input border border-bk-ink px-4 font-body text-sm font-bold text-bk-ink disabled:opacity-60"
              >
                {say("apply")}
              </button>
            </div>
            {(state === "wrong" || state === "cart") && (
              <p
                id={`${id}-status`}
                role="status"
                className={cn("font-body text-xs", rtl && "text-right", state === "wrong" ? "text-bk-danger" : "text-bk-ink-soft")}
              >
                {say(state)}
              </p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn("flex min-h-11 w-full items-center gap-1.5 font-body text-sm font-bold text-bk-ink-soft", rtl && "flex-row-reverse")}
          >
            <MaterialIcon name="local_offer" className="text-lg" />
            {say("ask")}
          </button>
        ))}
    </div>
  );
}
