"use client";

import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";
import { DISPLAY, DISPLAY_VARIABLES } from "./display-font";

/** Nothing found: what was typed, big, and the words it was probably meant to be. */
export function SearchEmpty({ query, meant, onUseMeant }: { query: string; meant: string | null; onUseMeant: (text: string) => void }) {
    const { t } = useLanguage();
    return (
        <div className={cn(DISPLAY_VARIABLES, "animate-fade-in px-6 py-10 text-center")}>
            <p className="text-sm font-medium text-muted"><bdi>{t("search.noResults")}</bdi></p>
            <p className={cn(DISPLAY, "mx-auto mt-1 max-w-xl truncate py-1 text-5xl leading-tight text-foreground")}><bdi>{query}</bdi></p>
            {meant && (
                <button type="button" onClick={() => onUseMeant(meant)} className="mt-5 rounded-full bg-[#d91f36] px-6 py-2.5 text-base font-bold text-white">
                    <bdi>{t("search.didYouMean", { text: meant })}</bdi>
                </button>
            )}
        </div>
    );
}
