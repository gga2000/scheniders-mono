import { Card5 } from "../card";
import { METRE_WORD, waterMetres } from "../facts";
import { photosOf } from "../scene";
import { shelfOf, WIDE_ON_COMPUTER } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_ghatsa");

// The shelf is tiled like the pool: every watch is one tile, with the same
// sandy lines between them.
const CSS = `
.bk-g5-ghatsa{--grout:#cfc1a1;--shot-one:1;--shot-wide:1/.9;--row5:3px;--col5:3px;--row5-wide:3px;--col5-wide:3px;padding:3px;margin-inline:-1rem;background:var(--grout)}
.bk-g5-ghatsa>*{background:var(--bk-surface)}
.bk-g5-ghatsa .bk-c5-words{padding:.8rem .9rem 1rem}
.bk-g5-ghatsa .bk-c5 h3,.bk-g5-ghatsa .bk-c5-price{font-weight:700;font-size:1.1875rem;line-height:1.4}
.bk-g5-ghatsa .bk-c5-price{font-weight:800}
.bk-gh-deep{position:absolute;z-index:1;top:.6rem;inset-inline-start:.6rem;display:inline-flex;align-items:center;gap:.3rem;padding:.2rem .7rem;border-radius:99px;background:rgb(4 50 58/.82);color:#fff;font-size:.8125rem;font-weight:700;line-height:1.7;pointer-events:none}
.bk-gh-deep svg{width:.85rem;height:.85rem;fill:currentColor}
@media (min-width:700px){.bk-g5-ghatsa{margin-inline:0}.bk-g5-ghatsa>${WIDE_ON_COMPUTER} h3{font-size:1.75rem}}
`;

/** How deep it goes, when the shop wrote it down. */
function DepthMark({ metres, unit }: { metres: number; unit: string }) {
  return (
    <span className="bk-gh-deep">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1s5 5.6 5 9a5 5 0 0 1-10 0c0-3.4 5-9 5-9z" />
      </svg>
      {metres} {unit}
    </span>
  );
}

function GhatsaCard(props: LookCardProps) {
  const metres = waterMetres(props.product, props.locale);
  return (
    <>
      <style href="bk-t5-card-ghatsa" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} mark={metres !== null && <DepthMark metres={metres} unit={METRE_WORD[props.locale]} />} />
    </>
  );
}

export const ghatsaGrid = shelfOf("ghatsa", "fives", GhatsaCard, { tall: photo("fins") });
