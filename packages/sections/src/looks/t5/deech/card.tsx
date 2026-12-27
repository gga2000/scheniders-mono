import { Card5 } from "../card";
import { photosOf } from "../scene";
import { shelfOf, WIDE_ON_COMPUTER } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_deech");

// Our eggs were photographed on the colour of the page itself, so they stand
// on it with no frame. A photo of the shop's own brings its own ground and
// gets rounded corners.
const CSS = `
.bk-g5-deech{--shot-one:1;--shot-wide:1/.86;--row5:1.5rem;--col5:0rem;--row5-wide:2rem;--col5-wide:0rem;--act:.5rem;margin-inline:-.75rem}
.bk-g5-deech .bk-c5-shot{background:none}
.bk-g5-deech .bk-c5-words{padding:0 .9rem;margin-top:-.4rem;position:relative}
.bk-g5-deech .bk-c5 h3,.bk-g5-deech .bk-c5-price{font-weight:700;font-size:1.25rem;line-height:1.4}
.bk-g5-deech .bk-c5-price{font-weight:800;color:#ffd873}
.bk-g5-deech:has([data-own]){--round-shot:1.75rem;--col5:.75rem;--col5-wide:1.25rem;margin-inline:0}
.bk-g5-deech:has([data-own]) .bk-c5-words{padding-inline:.35rem;margin-top:.7rem}
@media (min-width:700px){.bk-g5-deech>${WIDE_ON_COMPUTER} h3{font-size:1.75rem}.bk-g5-deech{--act:1rem}}
`;

function DeechCard(props: LookCardProps) {
  return (
    <>
      <style href="bk-t5-card-deech" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} />
    </>
  );
}

export const deechGrid = shelfOf("deech", "fives", DeechCard, { tall: photo("shadow") });
