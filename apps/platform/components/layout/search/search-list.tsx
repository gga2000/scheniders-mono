"use client";

import { Fragment, type RefObject } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { QuickFindRow } from "../quick-find-row";
import { SearchResultRow } from "./search-result-row";
import type { SearchGroup, SearchRow } from "./search-rows";
import { useRowAim } from "./use-row-aim";

/** The heading over each run of rows. */
const GROUP_LABEL: Readonly<Record<SearchGroup, string>> = {
    recent: "search.recent",
    goTo: "search.goTo",
    places: "search.places",
    orders: "nav.orders",
    customers: "nav.customers",
    products: "nav.products",
};

interface SearchListProps {
    /** Each row is `${id}-${row.key}`. */
    id: string;
    rows: readonly SearchRow[];
    activeIndex: number;
    /** What was typed: its letters are in colour on the rows. */
    query: string;
    /** Several kinds are listed, so each run of rows says which it is. */
    headings: boolean;
    /** What stands beside the list: the pointer may cross other rows on its way to the buttons there. */
    beside: RefObject<HTMLElement | null>;
    onPick: (row: SearchRow) => void;
    onOpen: (row: SearchRow) => void;
}

/** The rows of the top search, under their headings. */
export function SearchList({ id, rows, activeIndex, query, headings, beside, onPick, onOpen }: SearchListProps) {
    const { t } = useLanguage();
    const aim = useRowAim(beside);
    return (
        <div id={id} role="listbox" aria-label={t("search.placeholder")} onMouseLeave={aim.leave} className="px-2.5 pb-3">
            {rows.map((row, index) => {
                const rowProps = {
                    id: `${id}-${row.key}`,
                    active: index === activeIndex,
                    pillId: `${id}-pill`,
                    query,
                    onClick: () => onOpen(row),
                    // Not onMouseEnter: a list that scrolls under a resting mouse must not steal the row.
                    onMouseMove: (event: React.MouseEvent) => aim.over(event, () => onPick(row)),
                    onMouseLeave: aim.forget,
                };
                return (
                    <Fragment key={row.key}>
                        {headings && row.group !== rows[index - 1]?.group && (
                            <p role="presentation" className="px-3 pb-1.5 pt-3.5 text-xs font-semibold text-muted-foreground"><bdi>{t(GROUP_LABEL[row.group])}</bdi></p>
                        )}
                        {"entry" in row
                            ? <QuickFindRow entry={row.entry} {...rowProps} />
                            : <SearchResultRow result={row.result} recent={row.group === "recent"} {...rowProps} />}
                    </Fragment>
                );
            })}
        </div>
    );
}
