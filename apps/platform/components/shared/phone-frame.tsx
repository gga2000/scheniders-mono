import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const PHONE_BEZEL = 10;

/** A phone's body, `width` pixels wide. Whatever is on its screen goes in `children`; the screen does not clip it. */
export function PhoneFrame({ width, height, className, screenClassName, children }: {
    width: number;
    /** The screen's height, in pixels. */
    height: number;
    className?: string;
    screenClassName?: string;
    children: ReactNode;
}) {
    const body: CSSProperties = { width, padding: PHONE_BEZEL };
    return (
        <div
            className={cn("relative shrink-0 rounded-[44px] bg-[#0d0b0a] shadow-[0_50px_90px_-30px_rgba(0,0,0,0.75),inset_0_0_0_1.5px_rgba(255,255,255,0.16)]", className)}
            style={body}
        >
            <div className={cn("relative rounded-[34px] bg-[#FDF8F0]", screenClassName)} style={{ height }}>
                {children}
            </div>
        </div>
    );
}
