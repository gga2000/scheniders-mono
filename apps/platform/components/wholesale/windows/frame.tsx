"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { TriangleAlert, X } from "lucide-react";
import { Dialog, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { useBackCloses } from "@scheniders/ui/use-back-closes";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhoneScreen } from "@/hooks/use-phone-screen";
import { cn } from "@/lib/utils";
import { DISPLAY, FILL_BUTTON, MAIN_BUTTON, NOTE } from "../look";

const WIDTH = {
    s: "w-[min(620px,calc(100vw-48px))]",
    m: "w-[min(860px,calc(100vw-48px))]",
    l: "w-[min(1180px,calc(100vw-48px))]",
} as const;

interface FrameProps {
    title: string;
    icon: ComponentType<{ className?: string }>;
    size?: keyof typeof WIDTH;
    /** Beside the title: whose window it is. */
    head?: ReactNode;
    footer?: ReactNode;
    onClose: () => void;
    bodyClassName?: string;
    children: ReactNode;
}

/** What is lined up by hand for the computer changes side where the window reads from the right. */
const MIRRORED = "rtl:[&_.text-left]:text-right rtl:[&_.text-right]:text-left";

/** One window over the wholesale pages; the whole screen on a phone, where it reads from the page's own side. */
export function Frame({ title, icon: Icon, size = "m", head, footer, onClose, bodyClassName, children }: FrameProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const phone = usePhoneScreen();
    useBackCloses(onClose);
    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogWindowContent
                dir={phone ? dir : undefined}
                overlayClassName="bg-[#1d1715]/60"
                className={cn(
                    balooArabic.variable, balooDigits.variable, phone && MIRRORED,
                    "wholesale bidi-text left-1/2 top-1/2 max-h-[94dvh] -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-(--background) shadow-2xl", WIDTH[size],
                    "max-md:inset-0 max-md:h-dvh max-md:max-h-none max-md:w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none",
                )}
            >
                <header className="flex min-h-[74px] shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--card-border) px-5 py-3 max-md:min-h-16 max-md:px-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#f1ebdf] dark:bg-white/[0.08] text-foreground max-md:hidden"><Icon className="size-5" /></span>
                    <DialogTitle className={cn("text-[25px] font-bold leading-tight text-foreground max-md:text-[22px]", DISPLAY)}>{title}</DialogTitle>
                    <div className="flex min-w-0 flex-1 items-center">{head}</div>
                    <button type="button" aria-label={t("common.close")} onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full border border-(--card-border) bg-white text-foreground hover:bg-foreground/[0.05] dark:bg-white/[0.06]"><X className="size-5" aria-hidden="true" /></button>
                </header>
                <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 max-md:p-4", bodyClassName)}>{children}</div>
                {footer && <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-(--card-border) bg-white px-5 py-3.5 max-md:px-4 max-md:pb-[max(0.875rem,env(safe-area-inset-bottom))] dark:bg-white/[0.04]">{footer}</footer>}
            </DialogWindowContent>
        </Dialog>
    );
}

/** A press that lands where the save button just stood is not an answer. */
const SETTLES = 700;

/** One question before saving. It never blocks: the way back is the strong button, "yes" the quiet one. */
export function Asked({ question, yes, back, onYes, onBack, busy }: { question: ReactNode; yes: string; back: string; onYes: () => void; onBack: () => void; busy?: boolean }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setReady(true), SETTLES);
        return () => clearTimeout(timer);
    }, []);
    return (
        <>
            <p role="alert" className={cn(NOTE, "flex min-w-0 flex-1 basis-72 items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-[15px] font-semibold leading-relaxed")}><TriangleAlert className="size-5 shrink-0" aria-hidden="true" /><span className="[unicode-bidi:plaintext]">{question}</span></p>
            <div className="flex flex-wrap gap-2.5 max-md:w-full max-md:*:flex-1">
                <button type="button" disabled={!ready || busy} onClick={onYes} className={cn(FILL_BUTTON, "min-h-14 px-5")}>{yes}</button>
                <button type="button" onClick={onBack} className={cn(MAIN_BUTTON, "min-h-14 px-6 text-base")}>{back}</button>
            </div>
        </>
    );
}

/** What the window comes to, on the left of its footer. */
export function FootTotal({ words, children }: { words: ReactNode; children?: ReactNode }) {
    return (
        <div className="min-w-0 flex-1 max-md:flex max-md:basis-full max-md:items-baseline max-md:justify-between max-md:gap-3">
            <p className="truncate text-sm font-semibold text-muted-foreground">{words}</p>
            {children !== undefined && <p className={cn("text-[28px] font-bold leading-tight text-foreground", DISPLAY)}>{children}</p>}
        </div>
    );
}
