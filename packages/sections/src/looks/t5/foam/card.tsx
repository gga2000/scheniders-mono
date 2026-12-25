import { Card5 } from "../card";
import { photosOf } from "../scene";
import { shelfOf } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_foam");

// Our photos share one wall, so they join into one picture. A photo of the
// shop's own brings its own ground, so then every photo stands apart.
const CSS = `
.bk-g5-foam{--shot-one:1;--shot-wide:1/.94;--row5:1.6rem;--col5:0rem;--row5-wide:2rem;--col5-wide:0rem;margin-inline:-1rem}
.bk-g5-foam .bk-c5-words{padding-inline:1.1rem}
.bk-g5-foam .bk-c5 h3,.bk-g5-foam .bk-c5-price{font-weight:700;font-size:1.25rem;line-height:1.35}
.bk-g5-foam .bk-c5-price{font-weight:800}
.bk-g5-foam:has([data-own]){--round-shot:.9rem;--col5:.75rem;--col5-wide:1.25rem;margin-inline:0}
.bk-g5-foam:has([data-own]) .bk-c5-words{padding-inline:.25rem}
@media (min-width:700px){.bk-g5-foam>:is(:nth-child(5n+1),:last-child):not(:nth-last-child(4)) h3{font-size:1.75rem}}
`;

function FoamCard(props: LookCardProps) {
  return (
    <>
      <style href="bk-t5-card-foam" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} />
    </>
  );
}

export const foamGrid = shelfOf("foam", "fives", FoamCard, { tall: photo("wall"), wide: photo("wall-wide") });
