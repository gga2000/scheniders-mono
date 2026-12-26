import { Card5 } from "../card";
import { KILO, kilosOf } from "../facts";
import { photosOf } from "../scene";
import { shelfOf, WIDE_ON_COMPUTER, WIDE_ON_PHONE } from "../shelf";
import type { LookCardProps } from "../../types";
import { painted } from "./paint";

const photo = photosOf("t5_iron");

const CSS = `
.bk-g5-iron{--shot-one:1;--shot-wide:1/.92;--round-shot:3px;--round-act:3px;--col5:.6rem;--act:.5rem}
.bk-g5-iron .bk-c5 h3{font-weight:700}
.bk-c5-kg{flex:none;font-family:var(--number5,inherit);font-weight:900;font-size:2.6rem;line-height:.86;letter-spacing:-.03em;text-align:center}
.bk-c5-kg small{display:block;margin-top:.4rem;font-family:var(--bk-font-body);font-weight:700;font-size:.8125rem;line-height:1.2;letter-spacing:0}
@media (max-width:699px){.bk-g5-fives>${WIDE_ON_PHONE} .bk-c5-kg{font-size:4.75rem;${painted("22rem auto")}}}
@media (min-width:700px){
.bk-g5-iron{--col5-wide:.75rem}
.bk-g5-fives>${WIDE_ON_COMPUTER} .bk-c5-kg{font-size:4.75rem;${painted("22rem auto")}}
.bk-g5-fives>:nth-child(5n+1):last-child .bk-c5-kg{font-size:8rem;${painted("22rem auto")}}
}
`;

/** A piece of iron, its kilos as large as they are in the hand. */
function IronCard(props: LookCardProps) {
  const kilos = kilosOf(props.product, props.locale);
  return (
    <>
      <style href="bk-t5-card-iron" precedence="bk-sections">
        {CSS}
      </style>
      <Card5
        {...props}
        side={
          kilos !== null && (
            <p className="bk-c5-kg">
              {kilos}
              <small>{KILO[props.locale]}</small>
            </p>
          )
        }
      />
    </>
  );
}

export const ironGrid = shelfOf("iron", "fives", IronCard, { tall: photo("wall") });
