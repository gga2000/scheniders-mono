// The thank-you page's parcel (./parcel) for a packing desk: the same box, but it
// stands open with whatever was put in it, and shuts only when it is told to.
//
// ./parcel describes the shut box and where each part comes from. These rules only
// say how it stands while open: every flap where its closing starts, and no tape,
// roll or label yet. Shutting it takes them away, so the same closing plays from
// here; with motion off the box is simply open or shut. A new box fades in, after
// --p-wait where one is set around it.

import type { ReactNode } from "react";
import { Parcel } from "./parcel";

export function DeskParcel({ orderNumber, shut, children }: { orderNumber: string; shut: boolean; children: ReactNode }) {
  return (
    <>
      <style href="bk-desk-parcel" precedence="bk-sections">
        {CSS}
      </style>
      <Parcel orderNumber={orderNumber} stage={shut ? "shut" : "open"}>
        {children}
      </Parcel>
    </>
  );
}

const CSS = `
.bk-parcel:is([data-parcel=open],[data-parcel=shut]) .bk-parcel-box{animation:none}
.bk-parcel:is([data-parcel=open],[data-parcel=shut]) .p-label{font-size:13px}
.bk-parcel[data-parcel=open] .bk-parcel-view{animation:p-fade .2s linear var(--p-wait,0s) backwards}
.bk-parcel[data-parcel=open] :is(.p-flap,.p-tape,.p-tape-end,.p-label,.p-roll,.p-roll-turn,.p-roll i){animation:none}
.bk-parcel[data-parcel=open] :is(.p-tape,.p-tape-end,.p-label){visibility:hidden}
.bk-parcel[data-parcel=open] .p-flap::after{animation:none;opacity:.3}
.bk-parcel[data-parcel=open] .p-flap-left{transform:translateX(calc(var(--w)/-2)) rotateY(90deg) rotateX(34deg)}
.bk-parcel[data-parcel=open] .p-flap-right{transform:translateX(calc(var(--w)/2)) rotateY(90deg) rotateX(-46deg)}
.bk-parcel[data-parcel=open] .p-flap-back{transform:translateZ(calc(var(--d)/-2)) translateY(-.8px) rotateX(28deg)}
.bk-parcel[data-parcel=open] .p-flap-front{transform:translateZ(calc(var(--d)/2)) translateY(-.8px) rotateX(-52deg)}
`;
