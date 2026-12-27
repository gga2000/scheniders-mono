"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { findingCss } from "../../t6/finding";
import { moreOnTheGround, skinOf } from "../../t6/skin";
import { WallFooter, WallHeader, type WallLook } from "../wall-chrome";

// The rows of products run from edge to edge, wherever they are.
const GRID = "[data-store-root] [data-section-type=product_grid]";
const TO_EDGE = `${GRID}>section{padding-inline:0}
${GRID} :is([data-catalog-tools],[data-category-links]){margin-inline:0;padding-inline:1.25rem}
@media (min-width:1024px){${GRID} :is([data-catalog-tools],[data-category-links]){padding-inline:4rem}}
`;

const LOOK: WallLook = {
  id: "t9_khusla",
  skin: `${skinOf("999px", 900)}${moreOnTheGround}${TO_EDGE}${findingCss({ photo: "4/5", corner: "1.75rem", weight: 900, box: "1.5rem", centred: true, toEdge: true })}`,
  onWall: "text-[#fff1e0]",
  badge: "bg-[#fff1e0] text-[#2c140a]",
  name: "text-[1.75rem] font-black lg:text-[2.3rem]",
  links: "text-base font-bold",
  footer: "bg-bk-secondary text-bk-on-secondary",
  footerName: "text-6xl font-black leading-[1.3] lg:text-8xl lg:leading-[1.3]",
  footerButton: "bg-[#fff1e0] text-[#2c140a]",
};

export const KhuslaHeader = (p: LookHeaderProps) => <WallHeader p={p} look={LOOK} />;
export const KhuslaFooter = (p: LookFooterProps) => <WallFooter p={p} look={LOOK} />;
