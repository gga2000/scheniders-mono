"use client";

import { useVariantStore } from "../../../helpers/variant-store";
import { Smear } from "./smear";

const CSS = `
.rouge-swipe{animation:rouge-swipe 560ms cubic-bezier(.3,.1,.2,1) both}
@keyframes rouge-swipe{from{clip-path:inset(0 -20% 100% -20%)}to{clip-path:inset(-5% -20% -5% -20%)}}
@media (prefers-reduced-motion:reduce){.rouge-swipe{animation:none}}
`;

export function RougeSeamClient({ productId, option, colours }: { productId: string; option: string; colours: { label: string; hex: string }[] }) {
  const picked = useVariantStore((s) => s.picks[productId]?.[option]);
  const colour = colours.find((c) => c.label === picked) ?? colours[0];
  return (
    <span className="absolute left-24 top-0 lg:left-0 lg:top-[54%]">
      <style href="bk-rouge-seam" precedence="bk-sections">{CSS}</style>
      <span className="absolute w-9 -translate-x-1/2 -translate-y-1/2 -rotate-[86deg] drop-shadow-[0_2px_3px_rgb(60_0_10/.3)] lg:w-14 lg:rotate-6">
        <Smear key={colour.hex} colour={colour.hex} className="rouge-swipe" />
      </span>
    </span>
  );
}
