import { Card5 } from "../card";
import { frameNumbers } from "../facts";
import { photosOf } from "../scene";
import { shelfOf } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_lens");

// Two cards make one pair of glasses: each photo is a lens, a bridge joins
// them, an arm leaves on the outer side and the button is its hinge. A last
// one without a partner is a single eyeglass.
const ROUND = "20% 20% 46% 46%/22% 22% 54% 54%";
const RIM = `border-radius:${ROUND}`;
const BRIDGE = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 26" preserveAspectRatio="none"><path d="M0 7C9 1 14 0 22 0s13 1 22 7v19c-5-9-11-15-22-15S5 17 0 26z" fill="#15130f"/><path d="M4 7C11 2.6 15 2 22 2s11 .6 18 5" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="1.6"/></svg>`,
);
const CSS = `
.bk-g5-lens{--shot-one:1/.88;--row5:2.75rem;--col5:2.1rem;--row5-wide:3.75rem;--col5-wide:2.6rem;--gap5:var(--col5);padding-top:.6rem}
.bk-g5-lens .bk-c5-top{${RIM};padding:9px;background:#15130f;box-shadow:inset 0 2px 2px rgb(255 255 255/.34),inset 0 -3px 5px rgb(0 0 0/.55),.75rem 1rem 0 -.25rem rgb(91 82 63/.34),.75rem 1rem .9rem -.1rem rgb(91 82 63/.4)}
.bk-g5-lens .bk-c5-shot{border-radius:19% 19% 45% 45%/20% 20% 53% 53%}
.bk-g5-lens .bk-c5-shot::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1.5px rgb(0 0 0/.4),inset 0 .3rem .5rem rgb(0 0 0/.22)}
.bk-g5-lens .bk-c5-top::before{content:"";position:absolute;top:13%;width:1.25rem;height:1rem;background:#15130f;box-shadow:inset 0 2px 2px rgb(255 255 255/.34),.6rem .8rem .4rem -.1rem rgb(91 82 63/.34)}
.bk-g5-lens>:nth-child(odd) .bk-c5-top::before{inset-inline-end:100%;margin-inline-end:-5px;border-start-start-radius:.5rem;border-end-start-radius:.35rem}
.bk-g5-lens>:nth-child(even) .bk-c5-top::before{inset-inline-start:100%;margin-inline-start:-5px;border-start-end-radius:.5rem;border-end-end-radius:.35rem}
.bk-g5-lens>:nth-child(odd):last-child .bk-c5-top::before{content:none}
.bk-g5-lens>:nth-child(odd):not(:last-child) .bk-c5-top::after{content:"";position:absolute;z-index:1;top:15%;inset-inline-start:100%;margin-inline-start:-5px;width:calc(var(--gap5) + 10px);height:calc(var(--gap5)*.62);background:url("data:image/svg+xml,${BRIDGE}") 0 0/100% 100%;filter:drop-shadow(.6rem .85rem .25rem rgb(91 82 63/.36))}
.bk-g5-lens .bk-c5-act{bottom:auto;top:-.35rem;--bk-primary:var(--bk-accent);--bk-on-primary:#15130f}
.bk-g5-lens>:nth-child(odd) .bk-c5-act{inset-inline:-.5rem auto}
.bk-g5-lens>:nth-child(even) .bk-c5-act{inset-inline:auto -.5rem}
.bk-g5-lens .bk-c5-words{justify-content:center;text-align:center;padding-top:1.35rem}
.bk-g5-lens .bk-c5-price{justify-content:center}
.bk-c5-52{display:block;direction:ltr;margin-top:.15rem;font-size:.875rem;font-weight:600;letter-spacing:.02em;opacity:.72}
.bk-g5-lens>[data-load-more]{height:auto;align-self:flex-start;aspect-ratio:1/.88;min-height:0!important;--more5-round:${ROUND};--more5:#15130f;--bk-ink:#f7f2e8;--bk-ink-soft:#f7f2e8cc;--bk-surface:#15130f}
@media (min-width:700px){
.bk-g5-lens{--gap5:var(--col5-wide)}
.bk-g5-lens .bk-c5-top::before{width:calc(var(--gap5)*.5 + 6px)}
}
`;

function LensCard(props: LookCardProps) {
  const numbers = frameNumbers(props.product, props.locale);
  return (
    <>
      <style href="bk-t5-card-lens" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} note={numbers && <span className="bk-c5-52">{[numbers.lens, numbers.bridge, numbers.arm].filter(Boolean).join("-")}</span>} />
    </>
  );
}

export const lensGrid = shelfOf("lens", "pairs", LensCard, { tall: photo("wall") });
