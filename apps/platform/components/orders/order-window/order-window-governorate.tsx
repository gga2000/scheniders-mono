"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { normalizeArabic } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getGovernoratesInPickOrder, governorateName, type Governorate } from "@/lib/address-validator";
import { cn } from "@/lib/utils";

/**
 * The field that opens the list, dressed as the window's other fields
 * (OW_FIELD). Its focus is a shadow, not a ring: the dark theme paints any
 * dialog button whose class holds both "ring-" and "foreground" red.
 */
const TRIGGER =
    "relative flex h-9 w-full items-center gap-2 rounded-xl border border-[var(--ow-field-line,var(--ow-line))] bg-[var(--ow-field-bg,var(--card-bg))] pe-3 ps-1.5 text-left text-sm font-medium transition-[background-color,box-shadow] focus-visible:outline-none! focus-visible:shadow-[0_0_0_2px_var(--ow-field-ring,var(--card-border))] data-[state=open]:shadow-[0_0_0_2px_var(--ow-field-ring,var(--card-border))]";

export interface GovernorateChoice {
    /** Its place in the list, from 1: Baghdad 1, Basra 2, and so on. */
    number: number;
    gov: Governorate;
    name: string;
    capital: string | null;
}

/** The governorates as this picker lists them: the pick order, numbered from 1. */
export function governorateChoices(language: "ar" | "en"): GovernorateChoice[] {
    return getGovernoratesInPickOrder().map((gov, index) => {
        const name = governorateName(gov, language);
        const capital = (language === "en" ? gov.alternativeNameEn : gov.alternativeName) ?? null;
        return { number: index + 1, gov, name, capital: capital && capital !== name ? capital : null };
    });
}

/**
 * The choices a typed query keeps. Digits pick by number (the exact number
 * first, then the numbers that start with it); words match the name, the
 * capital, or the other name in either language.
 */
export function filterGovernorates(choices: GovernorateChoice[], query: string): GovernorateChoice[] {
    const q = normalizeArabic(query.trim()).toLowerCase();
    if (!q) return choices;
    if (/^\d+$/.test(q)) {
        const exact = choices.filter((c) => String(c.number) === q);
        const starts = choices.filter((c) => String(c.number) !== q && String(c.number).startsWith(q));
        return [...exact, ...starts];
    }
    return choices.filter((c) =>
        [c.gov.nameAr, c.gov.nameEn, c.gov.alternativeName, c.gov.alternativeNameEn, c.name]
            .filter((text): text is string => Boolean(text))
            .some((text) => normalizeArabic(text).toLowerCase().includes(q)),
    );
}

/** The number tile in front of a governorate. */
function NumberTile({ number, on }: { number: number; on?: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] font-mono text-[11.5px] font-bold tabular-nums",
                on ? "bg-amber-500 text-white dark:bg-amber-400 dark:text-amber-950" : "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
            )}
        >
            {number}
        </span>
    );
}

/**
 * The governorate field of the order window: a field that opens a numbered
 * list of the 18 governorates in two columns, with a search on top. Type a
 * name, a capital or a number, then Enter takes the first match.
 */
export function OrderWindowGovernorate({ value, onPick, placeholder, searchPlaceholder, emptyText, "aria-describedby": describedBy }: {
    /** The Arabic name, as `orders.city` stores it. */
    value: string;
    onPick: (gov: Governorate) => void;
    placeholder: string;
    searchPlaceholder: string;
    emptyText: string;
    /** The id of the field's error line. */
    "aria-describedby"?: string;
}) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);

    const choices = useMemo(() => governorateChoices(language === "en" ? "en" : "ar"), [language]);
    const shown = useMemo(() => filterGovernorates(choices, query), [choices, query]);
    const picked = choices.find((c) => c.gov.nameAr === value) ?? null;

    const openChange = (next: boolean) => {
        setOpen(next);
        setQuery("");
        // Open on the picked one, so Enter keeps it.
        setActive(next && picked ? Math.max(0, choices.indexOf(picked)) : 0);
    };
    const pick = (choice: GovernorateChoice) => {
        onPick(choice.gov);
        setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (shown.length === 0) return;
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + shown.length) % shown.length);
        } else if (e.key === "Enter") {
            e.preventDefault();
            const choice = shown[Math.min(active, shown.length - 1)];
            if (choice) pick(choice);
        }
    };

    return (
        <Popover open={open} onOpenChange={openChange}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-edit-field="city"
                    data-governorate-picker=""
                    aria-haspopup="listbox"
                    aria-describedby={describedBy}
                    className={TRIGGER}
                >
                    <bdi dir={dir} className="flex min-w-0 flex-1 items-center gap-2">
                        {picked ? (
                            <>
                                <NumberTile number={picked.number} />
                                <span className="truncate font-semibold">{picked.name}</span>
                                {picked.capital && <span className="truncate text-xs font-medium text-muted-foreground">{picked.capital}</span>}
                            </>
                        ) : (
                            <span className="truncate px-1.5 text-muted-foreground">{placeholder}</span>
                        )}
                    </bdi>
                    <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                sideOffset={6}
                collisionPadding={12}
                className="z-[70] w-[372px] overflow-hidden rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-0 shadow-[0_18px_44px_-14px_rgba(40,30,15,0.28)]"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement | null)?.querySelector<HTMLInputElement>("input")?.focus();
                }}
            >
                <div dir={dir} data-governorate-list="">
                    <div className="border-b border-[var(--card-border)] p-2">
                        <label className="flex h-9 items-center gap-2 rounded-xl bg-amber-50/70 px-3 ring-1 ring-amber-200/70 focus-within:ring-2 focus-within:ring-amber-300 dark:bg-amber-400/[0.06] dark:ring-amber-300/20">
                            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-700/70 dark:text-amber-200/70" />
                            <input
                                value={query}
                                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                                onKeyDown={onKeyDown}
                                placeholder={searchPlaceholder}
                                aria-label={searchPlaceholder}
                                className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-medium text-foreground shadow-none outline-none ring-0 placeholder:text-muted-foreground focus:shadow-none! focus-visible:outline-none!"
                            />
                        </label>
                    </div>
                    {shown.length === 0 ? (
                        <p className="px-4 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
                    ) : (
                        <ul role="listbox" aria-label={placeholder} className="grid grid-cols-2 gap-0.5 p-1.5">
                            {shown.map((choice, index) => {
                                const on = picked?.gov.code === choice.gov.code;
                                return (
                                    <li key={choice.gov.code} role="option" aria-selected={on}>
                                        <button
                                            type="button"
                                            onClick={() => pick(choice)}
                                            onMouseEnter={() => setActive(index)}
                                            data-active={index === active || undefined}
                                            className={cn(
                                                "flex h-10 w-full items-center gap-2 rounded-[11px] px-2 text-start transition-colors focus-visible:outline-none! focus-visible:shadow-[0_0_0_2px_#FCD34D]",
                                                on ? "bg-amber-50 dark:bg-amber-400/10" : "data-[active]:bg-[var(--ow-tint)] dark:data-[active]:bg-zinc-700/40",
                                                index === active && on && "bg-amber-100/80 dark:bg-amber-400/15",
                                            )}
                                        >
                                            <NumberTile number={choice.number} on={on} />
                                            <span className="flex min-w-0 flex-1 flex-col leading-tight">
                                                <span className="truncate text-[13px] font-semibold text-foreground">{choice.name}</span>
                                                {choice.capital && <span className="truncate text-[11px] font-medium text-muted-foreground">{choice.capital}</span>}
                                            </span>
                                            {on && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
