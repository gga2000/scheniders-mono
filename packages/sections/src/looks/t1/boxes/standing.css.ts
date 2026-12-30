// Shoes and bags on the lid of the order's parcel, side by side: as large as
// their number allows, and none of them covering another.

import { on } from "../order-parts";
import { CUT, PRINT, PRINTED, SHOES } from "./order-box";

const row = (count: string) => `:is(${on("order")} [data-packed${count}],${on("thanks")}>div>[data-order-stage]>[data-thanks-pieces${count}])`;
const ROW = row("");

export const STANDING = `
${ROW}{--w:min(100cqw / (var(--n) - .12 * (var(--n) - 1)),100cqh * 1.55,var(--largest,100cqw));position:relative;display:flex;align-items:flex-end;justify-content:center;container-type:size}
${[1, 2, 3, 4].map((n) => `${row(`="${n}"`)}{--n:${n}}`).join("\n")}
${ROW}>span{position:relative;flex:none;width:var(--w);height:100cqh;overflow:visible}
${ROW}>span+span{margin-inline-start:calc(var(--w) * -.12)}
${ROW}>span:has(${PRINT})+span:has(${PRINT}){margin-inline-start:0}
${ROW}>span:has(${PRINT}){width:min(100cqw / var(--n),100cqh + 1rem)}
${ROW} ${CUT}{${SHOES}}
${ROW} ${PRINT}{${PRINTED}}
`;
