"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { findingCss } from "../../t6/finding";
import { moreOnTheGround, skinOf } from "../../t6/skin";
import { WallFooter, WallHeader, type WallLook } from "../wall-chrome";

// Over the opening the bar is the band along the top of the bag.
const BAND = `[data-look-header=t9_janta].absolute{background:url(/example-products/looks/t9_janta/strap.webp) 0 50%/auto 100% repeat-x;box-shadow:0 8px 16px rgb(90 52 0/.4)}
`;

const LOOK: WallLook = {
  id: "t9_janta",
  skin: `${skinOf("1.1rem", 800)}${moreOnTheGround}${BAND}${findingCss({ photo: "4/5", corner: "1.2rem", weight: 800, box: "1.1rem" })}`,
  onWall: "text-[#2a1a02]",
  badge: "bg-[#2a1a02] text-[#fff6d9]",
  name: "text-[1.6rem] font-extrabold lg:text-[2.3rem]",
  links: "text-base font-bold",
  footer: "bg-bk-secondary text-bk-on-secondary",
  footerName: "text-5xl font-extrabold leading-[1.3] lg:text-8xl lg:leading-[1.3]",
  footerButton: "bg-[#f6ca5e] text-[#2a1a02]",
};

export const JantaHeader = (p: LookHeaderProps) => <WallHeader p={p} look={LOOK} />;
export const JantaFooter = (p: LookFooterProps) => <WallFooter p={p} look={LOOK} />;
