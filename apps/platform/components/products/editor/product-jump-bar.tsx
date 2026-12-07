"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

export interface JumpItem {
    /** The id of the section it scrolls to. */
    id: string;
    label: string;
    /** A quiet word after the label: a count, or «فارغ» for an empty part. */
    note?: string;
}

interface ProductJumpBarProps {
    items: JumpItem[];
    /** Quiet facts at the far end of the bar (lifetime sales). */
    aside?: React.ReactNode;
}

/**
 * The row under the editor's header: one stop per part of the page. It stays
 * on screen, marks the part being read, and a click scrolls there.
 */
export function ProductJumpBar({ items, aside }: ProductJumpBarProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const barRef = useRef<HTMLElement>(null);
    const [active, setActive] = useState(items[0]?.id);
    const ids = items.map((i) => i.id).join(" ");

    useEffect(() => {
        const list = ids.split(" ");
        const onScroll = (e?: Event) => {
            // The part whose top has passed under the bar is the one being read
            // (a jump parks a part's top a little under the bar, so allow for that).
            const line = (barRef.current?.getBoundingClientRect().bottom ?? 0) + 72;
            let current = list[0];
            for (const id of list) {
                const el = document.getElementById(id);
                if (el && el.getBoundingClientRect().top <= line) current = id;
            }
            // At the very end the last short parts never reach the bar: the last one in view wins.
            const box = e?.target instanceof Element ? e.target : document.scrollingElement;
            if (box && box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2) {
                for (const id of list) {
                    const el = document.getElementById(id);
                    if (el && el.getBoundingClientRect().top < window.innerHeight) current = id;
                }
            }
            setActive(current);
        };
        onScroll();
        // Capture: the page may scroll inside the app's content area, not the window.
        document.addEventListener("scroll", onScroll, { capture: true, passive: true });
        return () => document.removeEventListener("scroll", onScroll, { capture: true });
    }, [ids]);

    const jump = (id: string) => {
        setActive(id);
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return (
        <nav ref={barRef} aria-label={t("products.ed.nav.label")} className="flex items-end justify-between gap-6">
            <ul className="flex items-end gap-6 sm:gap-8 overflow-x-auto">
                {items.map((item) => {
                    const on = item.id === active;
                    return (
                        <li key={item.id} className="shrink-0">
                            <button
                                type="button"
                                onClick={() => jump(item.id)}
                                aria-current={on ? "true" : undefined}
                                className={cn(
                                    "py-3 text-sm border-b-2 transition-colors whitespace-nowrap",
                                    on
                                        ? "border-foreground text-foreground font-semibold"
                                        : "border-transparent text-muted hover:text-foreground",
                                )}
                            >
                                {/* Label and note in one run, so an Arabic note reads after its label. */}
                                <bdi dir={textDir}>
                                    {item.label}
                                    {item.note && <span className="font-normal text-[var(--foreground-muted)]"> {item.note}</span>}
                                </bdi>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {aside && <div className="hidden lg:block pb-3 shrink-0">{aside}</div>}
        </nav>
    );
}
