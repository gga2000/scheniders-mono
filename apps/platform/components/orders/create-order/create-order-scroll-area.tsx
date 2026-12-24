"use client";

import { useRef, type ReactNode } from "react";
import { FillLight } from "./fill-effect";
import { CreateOrderVoiceFloat } from "./create-order-voice-float";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * New Order's scrolling body. The fill light rides inside it, so it scrolls
 * with the fields it lands on; «احجي الطلب» floats over its bottom edge while
 * the merchant scrolls down mid-recording.
 */
export function CreateOrderScrollArea({ m, children }: { m: CreateOrderModel; children: ReactNode }) {
    const scroller = useRef<HTMLDivElement>(null);
    return (
        <div className="relative">
            <div ref={scroller} className="relative max-h-[calc(100dvh-15.5rem)] overflow-y-auto">
                <FillLight fill={m.autoFill} />
                <div className="space-y-5 px-4 py-5">{children}</div>
            </div>
            <CreateOrderVoiceFloat m={m} scroller={scroller} />
        </div>
    );
}
