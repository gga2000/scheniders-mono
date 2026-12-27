import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A small second picture in the corner of a large one, in a white frame. */
export function ExampleCorner({ label, className, children }: { label?: string; className?: string; children: ReactNode }) {
    return (
        <span className={cn("absolute bottom-3.5 end-3.5 block aspect-square w-[30%] overflow-hidden rounded-[22px] border-4 border-white bg-white", className)}>
            {children}
            {label && <b className="absolute end-1.5 top-1.5 rounded-full bg-white px-2.5 py-0.5 text-[12px] text-[#1d1715]">{label}</b>}
        </span>
    );
}
