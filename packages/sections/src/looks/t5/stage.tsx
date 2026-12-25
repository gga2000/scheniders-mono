// The frame of the t5 scenes below the opening: a photo that fills the
// screen, a title on its quiet side and one control at the bottom. On a
// computer the title and the control stand together on the left, as in the
// opening. Server-safe.

import { StoreLink } from "../../helpers/store-context";
import { Art } from "./scene";
import type { Choice } from "./facts";

const STAGE_CSS = `
.bk-s5{position:relative;overflow:hidden;height:clamp(560px,calc(100svh - 24px),860px);container-type:size;background:var(--ground);color:var(--ink);font-family:var(--bk-font-body);-webkit-tap-highlight-color:transparent}
.bk-s5 img{user-select:none;-webkit-user-drag:none;max-width:none}
.bk-s5 :focus-visible{outline:3px solid currentColor;outline-offset:3px}
.bk-s5-ui{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:space-between;padding:min(38px,6cqh) 20px 22px;pointer-events:none}
.bk-s5-ui :is(a,button,input,label){pointer-events:auto}
.bk-s5-title{margin:0;font-family:var(--bk-font-display);font-weight:var(--weight,800);font-size:var(--size,clamp(34px,10.6cqw,48px));line-height:var(--line,1.18);text-wrap:balance;overflow-wrap:anywhere}
.bk-s5-foot{display:grid;gap:14px}
.bk-s5-picks{display:flex;gap:10px}
.bk-s5-picks a{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:10px;padding:8px;border-radius:var(--pick-round,16px);background:var(--pick,#fff);color:var(--pick-ink,#111);font-size:14px;line-height:1.35;animation:bk-s5-in .45s cubic-bezier(.2,.8,.2,1) backwards}
.bk-s5-picks a:only-child{flex:0 1 260px}
.bk-s5-picks a+a{animation-delay:.07s}
.bk-s5-picks img{flex:none;width:60px;height:60px;object-fit:cover;border-radius:calc(var(--pick-round,16px) - 6px)}
.bk-s5-picks a>span{min-width:0;white-space:nowrap}
.bk-s5-picks b{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-weight:700}
@container (max-width:380px){.bk-s5-picks a{gap:8px;font-size:13px}.bk-s5-picks img{width:50px;height:50px}}
@keyframes bk-s5-in{from{opacity:0;translate:0 10px}}
.bk-s5-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;background:none;cursor:pointer;touch-action:pan-y}
@media (min-width:760px){
.bk-s5{height:clamp(480px,min(calc(100svh - 64px),54vw),900px)}
.bk-s5-ui{inset:0 auto 0 5cqw;width:36cqw;max-width:560px;justify-content:center;gap:min(34px,5cqh);padding:0}
.bk-s5-title{font-size:var(--size-wide,min(4.6cqw,10.5cqh))}
.bk-s5-picks a{font-size:15px}
}
@media (prefers-reduced-motion:reduce){.bk-s5-picks a{animation:none}}
`;

export function StageStyle() {
  return (
    <style href="bk-t5-stage" precedence="bk-sections">
      {STAGE_CSS}
    </style>
  );
}

/** The two products that answer the choice the shopper just made. */
export function Picks({ items }: { items: readonly Choice[] }) {
  if (items.length === 0) return null;
  return (
    <div className="bk-s5-picks">
      {items.slice(0, 2).map((item) => (
        <StoreLink key={item.id} href={item.href}>
          {item.image && <Art tall={item.image} vw={[16, 5]} />}
          <span>
            <b>{item.title}</b>
            <bdi>{item.price}</bdi>
          </span>
        </StoreLink>
      ))}
    </div>
  );
}
