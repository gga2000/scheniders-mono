"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { findingCss } from "../../t6/finding";
import { moreOnTheGround, skinOf } from "../../t6/skin";
import { WallFooter, WallHeader, type WallLook } from "../wall-chrome";

const LOOK: WallLook = {
  id: "t9_qardeela",
  skin: `${skinOf("999px", 900)}${moreOnTheGround}${findingCss({ photo: "4/5", corner: "1rem", weight: 900, centred: true })}`,
  onWall: "text-[#fdf6dc]",
  badge: "bg-[#fdf6dc] text-[#06351f]",
  name: "text-[1.9rem] font-black lg:text-[2.7rem]",
  links: "text-base font-bold",
  footer: "bg-bk-secondary text-bk-on-secondary",
  footerName: "text-6xl font-black leading-[1.2] lg:text-9xl lg:leading-[1.2]",
  footerButton: "bg-[#fdf6dc] text-[#06351f]",
};

export const QardeelaHeader = (p: LookHeaderProps) => <WallHeader p={p} look={LOOK} />;
export const QardeelaFooter = (p: LookFooterProps) => <WallFooter p={p} look={LOOK} />;
