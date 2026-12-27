"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

const BACK = "-ms-3 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground hover:bg-foreground/5 active:bg-foreground/5";

interface PhotosHeaderProps {
    title: string;
    /** One line under the title. */
    under?: ReactNode;
    /** Back to the products where no step is left to go back to. */
    onBack?: () => void;
    /** At the end of the line: what is left to use, or one small action. */
    children?: ReactNode;
}

/** The top of every page of the product photos: the way back, a large title, and at most one or two small things. */
export function PhotosHeader({ title, under, onBack, children }: PhotosHeaderProps) {
    const { t, language } = useLanguage();
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    return (
        <header className="flex items-center gap-1">
            {onBack ? (
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className={BACK}>
                    <Back className="h-6 w-6" aria-hidden />
                </button>
            ) : (
                <QuietLink href="/products" aria-label={t("photos.back")} className={BACK}>
                    <Back className="h-6 w-6" aria-hidden />
                </QuietLink>
            )}
            <div className="min-w-0 flex-1">
                <h1 className={cn(DISPLAY, "line-clamp-2 text-[26px] leading-tight text-foreground md:text-[32px]")}>{title}</h1>
                {under && <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{under}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2 ps-2 empty:hidden">{children}</div>
        </header>
    );
}
