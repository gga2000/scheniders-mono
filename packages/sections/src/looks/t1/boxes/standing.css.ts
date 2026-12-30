// Shoes and bags on the lid of the order's parcel, side by side: as large as
// their number allows, and none of them covering another.

import { on } from "../order-parts";
import { CUT, PRINT, PRINTED, SHOES } from "./order-box";

const ROW = `${on("order", "thanks")} :is([data-packed],[data-thanks-pieces])`;
const nth = (n: number) => `${on("order", "thanks")} :is([data-packed="${n}"],[data-thanks-pieces="${n}"])`;

export const STANDING = `
${ROW}{--w:min(100cqw / (var(--n) - .12 * (var(--n) - 1)),100cqh * 1.55);position:relative;display:flex;align-items:flex-end;justify-content:center;container-type:size}
${[1, 2, 3, 4].map((n) => `${nth(n)}{--n:${n}}`).join("\n")}
${ROW}>span{position:relative;flex:none;width:var(--w);height:100cqh;overflow:visible}
${ROW}>span+span{margin-inline-start:calc(var(--w) * -.12)}
${ROW}>span:has(${PRINT})+span:has(${PRINT}){margin-inline-start:0}
${ROW}>span:has(${PRINT}){width:min(100cqw / var(--n),100cqh + 1rem)}
${ROW} ${CUT}{${SHOES}}
${ROW} ${PRINT}{${PRINTED}}
`;
