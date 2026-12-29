"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY, PHONE_LOOK } from "./phone-look";

/** A round button on the ink. */
export const INK_ROUND = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/12 text-white active:scale-95 [&_svg]:h-5 [&_svg]:w-5";

function onPageScroll(notify: () => void): () => void {
    window.addEventListener("scroll", notify, { passive: true });
    return () => window.removeEventListener("scroll", notify);
}

/** Whether the page has scrolled past the big name on its ink, so the head takes the name up. */
export function usePastName(px: number): boolean {
    return useSyncExternalStore(onPageScroll, () => window.scrollY > px, () => false);
}

interface InkHeadProps {
    /** Shown beside the way back; null while the big name under it can be read. */
    title: string | null;
    /** The page's name for whoever cannot see it. */
    name: string;
    onBack: () => void;
    tools?: ReactNode;
    /** Under the row, on the same ink. */
    children?: ReactNode;
}

/** The top of one thing's own page (a product, a customer): it takes the app's top bar's place. */
export function InkHead({ title, name, onBack, tools, children }: InkHeadProps) {
    const { t, language } = useLanguage();
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    return (
        <header className="sticky top-0 z-(--z-header) text-white" style={{ background: PHONE_LOOK.ink, paddingTop: "var(--safe-area-top)" }}>
            <div className="flex h-[60px] items-center gap-2 px-3">
                <button type="button" onClick={onBack} aria-label={t("phone.bar.back")} className={INK_ROUND}><Back aria-hidden="true" /></button>
                <h1 className={cn(PHONE_DISPLAY, "min-w-0 flex-1 truncate text-[20px] font-bold leading-tight")}>
                    {title ? <bdi>{title}</bdi> : <span className="sr-only">{name}</span>}
                </h1>
                {tools}
            </div>
            {children}
        </header>
    );
}
