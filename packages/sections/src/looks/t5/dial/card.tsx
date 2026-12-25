import { Card5 } from "../card";
import { caseWidth } from "../facts";
import { photosOf } from "../scene";
import { shelfOf, WIDE_ON_COMPUTER } from "../shelf";
import type { LookCardProps } from "../../types";

const photo = photosOf("t5_dial");

const CSS = `
.bk-g5-dial{--shot-one:4/5;--shot-wide:1/1.06;--round-shot:4px}
.bk-g5-dial .bk-c5-act{--bk-primary:var(--bk-on-secondary);--bk-on-primary:var(--bk-secondary);filter:drop-shadow(0 .2rem .5rem rgb(3 26 18/.3))}
.bk-c5-mm{position:absolute;top:.6rem;inset-inline-start:.6rem;display:grid;place-items:center;width:3rem;height:3rem;border-radius:50%;background:radial-gradient(circle,var(--bk-secondary) 57%,transparent 59%),repeating-conic-gradient(from -2deg,var(--bk-on-secondary) 0 4deg,transparent 4deg 30deg),var(--bk-secondary);color:var(--bk-on-secondary);font-size:.9375rem;font-weight:700;line-height:1;pointer-events:none}
@media (min-width:700px){.bk-g5-fives>:is(${WIDE_ON_COMPUTER},:nth-child(5n+1):last-child) .bk-c5-mm{width:4rem;height:4rem;font-size:1.25rem}}
`;

/** A watch and, on a small dial of its own, the width of its case. */
function DialCard(props: LookCardProps) {
  const mm = caseWidth(props.product, props.locale);
  return (
    <>
      <style href="bk-t5-card-dial" precedence="bk-sections">
        {CSS}
      </style>
      <Card5 {...props} mark={mm && <bdi className="bk-c5-mm">{mm}</bdi>} />
    </>
  );
}

export const dialGrid = shelfOf("dial", "fives", DialCard, { tall: photo("wall"), wide: photo("wall-wide") });
