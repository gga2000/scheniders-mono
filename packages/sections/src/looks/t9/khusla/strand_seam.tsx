// The buying sheet's edge: the shop's wave, where a straight line would be.

import { RISES, SIDES } from "./wave";

const cut = (shape: string) => ({ maskImage: shape, WebkitMaskImage: shape, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" });

export function StrandSeam({ rtl }: { rtl: boolean }) {
  return (
    <>
      {/* Low where the small photos are. */}
      <span className="absolute inset-x-0 bottom-0 h-9 bg-bk-surface lg:hidden" style={cut(rtl ? RISES.left : RISES.right)} />
      <span className={`absolute inset-y-0 hidden w-20 bg-bk-surface lg:block ${rtl ? "left-0" : "right-0"}`} style={cut(rtl ? SIDES.left : SIDES.right)} />
    </>
  );
}
