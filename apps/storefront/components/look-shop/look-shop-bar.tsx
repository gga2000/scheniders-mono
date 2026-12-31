"use client";

import { useEffect, useState } from "react";
import type { CartItem } from "@scheniders/shared";
import { LookStrip } from "./look-strip";
import { useSampleCart } from "./use-sample-cart";

/** Holds back links that leave the shop: its WhatsApp, phone and social
 *  pages belong to nobody. True while the note about it is on screen. */
function useNoWayOut(): boolean {
  const [held, setHeld] = useState(0);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.origin === window.location.origin || link.closest("[data-look-strip]")) return;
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

/** Over a preview shop (lib/look-shops): whose look this is, the way to choose
 *  it, and a note when the visitor taps something that would leave the shop.
 *  A look drawn for one shop has no way to choose it, so no line over it. */
export function LookShopBar({
  lookName,
  chooseHref,
  framed,
  sampleCart,
}: {
  lookName: string;
  chooseHref: string | null;
  framed: boolean;
  sampleCart: CartItem[];
}): React.ReactElement {
  const held = useNoWayOut();
  useSampleCart(sampleCart);

  return (
    <>
      {chooseHref && (
        <LookStrip action="اختار هذا الشكل" href={chooseHref} framed={framed}>
          متجر للعرض، شكل <b className="font-bold">{lookName}</b>
        </LookStrip>
      )}
      {held && (
        <p
          role="status"
          lang="ar"
          className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-[2147483000] mx-auto max-w-sm rounded-2xl bg-[#1d1715] px-4 py-3 text-center text-sm leading-relaxed text-white [direction:rtl]"
          style={{ fontFamily: "'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, sans-serif" }}
        >
          هذا متجر للعرض، فالواتساب والروابط اللي تطلع برّا ما تفتح منه.
        </p>
      )}
    </>
  );
}
