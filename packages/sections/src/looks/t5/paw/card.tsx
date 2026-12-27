import { Card5 } from "../card";
import { photosOf } from "../scene";
import { shelfOf } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_paw");

const CSS = `
.bk-g5-paw{--shot-one:1;--shot-wide:1/.94;--round-shot:2.1rem;--act:.65rem}
.bk-g5-paw .bk-c5-words{padding-inline:.4rem}
.bk-g5-paw .bk-c5 h3{font-weight:700}
.bk-g5-paw .bk-c5-price{font-weight:800}
.bk-g5-paw .bk-c5-act :is([data-catalog-add],a){transition:scale .25s cubic-bezier(.3,1.7,.5,1)}
@media (hover:hover){.bk-g5-paw .bk-c5:hover [data-catalog-add]{scale:1.12}}
@media (min-width:700px){.bk-g5-paw{--round-shot:2.5rem;--act:1rem}}
@media (prefers-reduced-motion:reduce){.bk-g5-paw .bk-c5-act :is([data-catalog-add],a){transition:none}}
`;

function PawCard(props: LookCardProps) {
  return (
    <>
      <style href="bk-t5-card-paw" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} />
    </>
  );
}

export const pawGrid = shelfOf("paw", "fives", PawCard, { tall: photo("violet") });
