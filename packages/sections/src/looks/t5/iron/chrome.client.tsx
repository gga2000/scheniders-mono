"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot } from "../chrome.client";
import { rootOf } from "../look-root";

const S = rootOf("iron");

const CSS = `
${S}{--t4-head:900;--line5:1.16;--round5:3px;--round-act:3px;--panel5:4px;--round-line:3px;--t4-corner:3px;--number5:Rubik,var(--bk-font-display);--foot5:#0f0705;--foot5-ink:#fff1e6;--name5:#d23c17;--sheet:#fff1e6;--sheet-alt:#f5ddca;--sheet-ink:#1f0f09;--icon5:#ff7a45}
`;

export const IronHeader = (props: LookHeaderProps) => <Bar {...props} look="iron" css={CSS} dark />;
export const IronFooter = (props: LookFooterProps) => <Foot {...props} />;
