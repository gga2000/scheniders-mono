"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { findingCss } from "../../t6/finding";
import { skinOf } from "../../t6/skin";
import { WallFooter, WallHeader, type WallLook } from "../wall-chrome";

const LOOK: WallLook = {
  id: "t9_humra",
  skin: `${skinOf("999px", 700)}${findingCss({ photo: "4/5", corner: "1.75rem", weight: 700, box: "1.5rem" })}`,
  onWall: "text-[#fff1ea]",
  badge: "bg-[#fff1ea] text-[#3a0610]",
  name: "text-[1.6rem] font-bold lg:text-[2.1rem]",
  links: "text-base font-semibold",
  footer: "bg-bk-secondary text-bk-on-secondary",
  footerName: "text-5xl font-bold leading-[1.4] lg:text-7xl lg:leading-[1.4]",
  footerButton: "bg-[#fff1ea] text-[#3a0610]",
};

export const HumraHeader = (p: LookHeaderProps) => <WallHeader p={p} look={LOOK} />;
export const HumraFooter = (p: LookFooterProps) => <WallFooter p={p} look={LOOK} />;
