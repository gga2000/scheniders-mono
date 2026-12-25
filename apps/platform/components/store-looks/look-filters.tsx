"use client";

import { useLanguage } from "@/hooks/use-language";
import type { LookShelf } from "./look-shelf";

/** Which looks the wall shows: all, those for the shop's own trade, or one kind of shop. */
export function LookFilters({ shelf }: { shelf: LookShelf }) {
    const { t } = useLanguage();
    return (
        <div role="group" aria-label={t("looks.filter")} className="scrollbar-hide -mx-1 flex gap-1.75 p-1 max-sm:overflow-x-auto sm:flex-wrap">
            {shelf.filters.map((filter) => (
                <button key={filter} type="button" aria-pressed={shelf.filter === filter} onClick={() => shelf.pick(filter)} className="looks-chip">
                    {filter === "all" || filter === "suits" ? t(`looks.filter.${filter}`) : t(`looks.group.${filter}`)}
                </button>
            ))}
        </div>
    );
}
