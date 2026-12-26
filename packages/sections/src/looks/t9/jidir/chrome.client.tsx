"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { findingCss } from "../../t6/finding";
import { moreOnTheGround, skinOf } from "../../t6/skin";
import { WallFooter, WallHeader, type WallLook } from "../wall-chrome";

// The add button and its counter are plates too.
const PLATES = `[data-store-root] :is([data-catalog-add],[data-catalog-stepper]){border-radius:.8rem;box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 4px #f4f7ff}
`;

const LOOK: WallLook = {
  id: "t9_jidir",
  skin: `${skinOf(".95rem", 800)}${moreOnTheGround}${PLATES}${findingCss({ photo: "5/6", corner: "1.1rem", weight: 800, box: "1rem" })}`,
  onWall: "text-[#f4f7ff]",
  badge: "bg-[#f4f7ff] text-[#0b3fc0]",
  name: "text-[1.55rem] font-extrabold lg:text-[2.2rem]",
  links: "text-base font-bold",
  footer: "bg-bk-secondary text-bk-on-secondary",
  footerName: "text-5xl font-extrabold leading-[1.3] lg:text-8xl lg:leading-[1.3]",
  footerButton: "bg-[#f4f7ff] text-[#0b3fc0]",
};

export const JidirHeader = (p: LookHeaderProps) => <WallHeader p={p} look={LOOK} />;
export const JidirFooter = (p: LookFooterProps) => <WallFooter p={p} look={LOOK} />;
