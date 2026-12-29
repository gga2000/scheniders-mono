"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";

/** Where the line stands before anyone drags it. */
const START = 46;

/** The new look, and over it the shop as it is up to a line the merchant
 *  drags. Without `before` there is no line, and the new look is as it was:
 *  its frame is never loaded again for it. */
export function BeforeAfter({ before, children }: { before: ReactNode | null; children: ReactNode }) {
    const { t } = useLanguage();
    const box = useRef<HTMLDivElement>(null);
    return (
        <div ref={box} className="absolute inset-0" style={{ "--cut": `${START}%` } as CSSProperties}>
            {children}
            {before !== null && (
                <>
                    <div className="looks-before">{before}</div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        defaultValue={START}
                        aria-label={t("looks.compare.slide")}
                        // Straight to the style: a drag moves a line over two living pages.
                        onChange={(e) => box.current?.style.setProperty("--cut", `${e.target.value}%`)}
                        className="looks-slide"
                    />
                    <div className="looks-cut" aria-hidden="true">
                        <span><ChevronsLeftRight className="size-6" strokeWidth={2.25} /></span>
                    </div>
                </>
            )}
        </div>
    );
}
