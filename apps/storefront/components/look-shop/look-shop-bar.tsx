"use client";

import { ArrowLeft, Store } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { CartItem } from "@scheniders/shared";
import { useCart } from "@/lib/cart-store";

const noSubscription = () => () => {};
const insideFrame = () => window.self !== window.top;

/** Whether the cart page of this visit has been looked after already. */
const CART_SEEN_KEY = "schn:look-shop-cart";

/** A visitor who jumps to the cart or the order form finds something in it,
 *  once: after their pretend order it is empty, as a shopper's would be. */
function useSampleCart(sample: CartItem[]): void {
  const pathname = usePathname();
  const wantsCart = /\/(?:cart|checkout)$/.test(pathname);
  useEffect(() => {
    if (!wantsCart || sample.length === 0) return;
    let left = false;
    void Promise.resolve(useCart.persist.rehydrate()).then(() => {
      if (left || sessionStorage.getItem(CART_SEEN_KEY)) return;
      sessionStorage.setItem(CART_SEEN_KEY, "1");
      if (useCart.getState().items.length === 0) useCart.setState({ items: sample });
    });
    return () => {
      left = true;
    };
  }, [wantsCart, sample]);
}

/** Holds back links that leave the shop: its WhatsApp, phone and social
 *  pages belong to nobody. True while the note about it is on screen. */
function useNoWayOut(): boolean {
  const [held, setHeld] = useState(0);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.origin === window.location.origin || link.closest("[data-look-shop-bar]")) return;
      e.preventDefault();
      setHeld((n) => n + 1);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    if (held === 0) return;
    const timer = window.setTimeout(() => setHeld(0), 4000);
    return () => window.clearTimeout(timer);
  }, [held]);
  return held > 0;
}

/**
 * The line over a preview shop: whose look this is, and the way back to
 * choose it. Inside the merchant app's own frame the page around it says
 * both, so only the note about held links shows there.
 */
export function LookShopBar({
  lookName,
  chooseHref,
  framed,
  sampleCart,
}: {
  lookName: string;
  chooseHref: string;
  /** The page was asked for by a frame (Sec-Fetch-Dest). */
  framed: boolean;
  sampleCart: CartItem[];
}): React.ReactElement {
  const inFrame = useSyncExternalStore(noSubscription, insideFrame, () => framed);
  const held = useNoWayOut();
  useSampleCart(sampleCart);

  return (
    <div data-look-shop-bar="" lang="ar" style={{ fontFamily: "'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, sans-serif" }}>
      {!inFrame && (
        <div className="flex min-h-[52px] flex-row-reverse items-center justify-between gap-3 bg-[#1d1715] px-4 py-2 text-white">
          <p className="flex min-w-0 flex-row-reverse items-center gap-2 text-sm leading-snug [direction:rtl]">
            <Store aria-hidden size={18} strokeWidth={2} className="shrink-0 text-[#ffd29a]" />
            <span className="min-w-0 truncate">
              متجر للعرض، شكل <b className="font-bold">{lookName}</b>
            </span>
          </p>
          <a
            href={chooseHref}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#d91f36] px-4 text-[13px] font-bold text-white"
          >
            <ArrowLeft aria-hidden size={15} strokeWidth={2.5} />
            اختار هذا الشكل
          </a>
        </div>
      )}
      {held && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-[2147483000] mx-auto max-w-sm rounded-2xl bg-[#1d1715] px-4 py-3 text-center text-sm leading-relaxed text-white [direction:rtl]"
        >
          هذا متجر للعرض، فالواتساب والروابط اللي تطلع برّا ما تفتح منه.
        </p>
      )}
    </div>
  );
}
