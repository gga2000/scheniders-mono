"use client";

import type { LookFooterProps, LookHeaderProps } from "../../types";
import { Bar, Foot } from "../chrome.client";
import { rootOf } from "../look-root";

const S = rootOf("dial");

// The name at the foot is painted with what glows on the hands at night.
const CSS = `
${S}{--t4-head:800;--t4-face:1.12;--line5:1.2;--panel5:.5rem;--round-line:4px;--t4-corner:4px;--t4-photo:4/5;--foot5:#07261b;--foot5-ink:#efe9da;--name5:#d2ffe6}
${S} .t5-foot .t4-foot-name{text-shadow:0 0 .04em rgb(150 255 205/.8),0 0 .15em rgb(40 230 140/.5),0 0 .55em rgb(20 190 110/.45)}
`;

export const DialHeader = (props: LookHeaderProps) => <Bar {...props} look="dial" css={CSS} />;
export const DialFooter = (props: LookFooterProps) => <Foot {...props} />;
