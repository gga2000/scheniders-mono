// A product as the box it comes in: its photo is printed on the front, and it
// stands turned a little, so one side shows. Whatever photo a shop has, the
// machine holds boxes.

import { cn } from "../../../helpers/utils";
import { FillPhoto, type SlimProduct } from "../../t3/shared";

/** How it stands, for an animation that starts or ends there. */
export const STANDING = "translate3d(calc(var(--bd)*-.1),0,calc(var(--bd)*-.57)) rotateY(-19deg) rotateX(0deg)";

/** `--bd` is how deep the box is. The one it stands in gives the perspective. */
export const BOX_CSS = `
.dug-box{position:absolute;inset:0;display:block;transform-style:preserve-3d;transform:${STANDING}}
.dug-box>i{position:absolute;background:#0b7a55}
.dug-box>i:nth-of-type(1){left:100%;top:0;width:var(--bd);height:100%;transform-origin:0 50%;transform:rotateY(90deg);background:linear-gradient(90deg,#0a6a49,#0f8c62)}
.dug-box>i:nth-of-type(2){right:100%;top:0;width:var(--bd);height:100%;transform-origin:100% 50%;transform:rotateY(-90deg);background:linear-gradient(270deg,#0a6a49,#0f8c62)}
.dug-box>i:nth-of-type(3){bottom:100%;left:0;height:var(--bd);width:100%;transform-origin:50% 100%;transform:rotateX(90deg);background:#3fbf90}
.dug-box>i:nth-of-type(4){top:100%;left:0;height:var(--bd);width:100%;transform-origin:50% 0;transform:rotateX(-90deg);background:#064a33}
.dug-shade::before{content:"";position:absolute;left:-8%;right:-18%;bottom:-4%;height:16%;background:radial-gradient(closest-side,rgb(0 45 32/.55),transparent)}
`;

export function ProductBox({ product, sizes, className, onEnd }: { product: SlimProduct; sizes: string; className?: string; onEnd?: () => void }) {
  return (
    <span className={cn("dug-box", className)} onAnimationEnd={onEnd}>
      <i />
      <i />
      <i />
      <i />
      <span className="absolute inset-0 overflow-hidden rounded-[2px] bg-[#0b7a55] ring-1 ring-inset ring-white/20">{product.image && <FillPhoto src={product.image} sizes={sizes} />}</span>
    </span>
  );
}
