"use client";

import type { CartItem } from "@scheniders/shared";
import { LookStrip } from "./look-strip";
import { useSampleCart } from "./use-sample-cart";

/** Over a merchant's own shop in a look they are trying on (lib/tenant.ts,
 *  triedShop): nobody else sees it, and one tap leads to where it is chosen. */
export function TriedShopBar({
  lookName,
  chooseHref,
  framed,
  sampleCart,
}: {
  lookName: string;
  chooseHref: string;
  framed: boolean;
  sampleCart: CartItem[];
}): React.ReactElement {
  useSampleCart(sampleCart);
  return (
    <LookStrip action="ارجع واختاره" href={chooseHref} framed={framed}>
      هذا متجرك بشكل <b className="font-bold">{lookName}</b>، بس إنت تشوفه
    </LookStrip>
  );
}
