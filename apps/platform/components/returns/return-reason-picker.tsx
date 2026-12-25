"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, Truck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { normalizeArabic } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * The return's reason as one picker (Ali, 19 Dec: «selectable, not all thrown
 * in there»): a button with the chosen reason, and a short searchable list
 * under it. The courier's reason, when there is one, is first and marked.
 */
export function ReturnReasonPicker({
    value, onChange, options, courierReason, label: name, className,
}: {
    value: string;
    onChange: (label: string) => void;
    /** The shop's reject reasons, in the shop's order. */
    options: readonly string[];
    courierReason?: string | null;
    /** Names the button for screen readers where several stand in a list; its own text is enough elsewhere. */
    label?: string;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");

    const all = useMemo(
        () => (courierReason ? [courierReason, ...options.filter((o) => o !== courierReason)] : [...options]),
        [options, courierReason],
    );
    const shown = useMemo(() => {
        const q = normalizeArabic(query.trim());
        return q ? all.filter((o) => normalizeArabic(o).includes(q)) : all;
    }, [all, query]);

    const pick = (label: string) => {
        onChange(label);
        setOpen(false);
        setQuery("");
    };

    return (
        <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(""); }}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-testid="return-reason-picker"
                    aria-haspopup="listbox"
                    aria-label={name && (value ? `${name}: ${value}` : name)}
                    className={cn(
                        "inline-flex h-10 min-w-64 max-w-sm max-md:w-full max-md:min-w-0 max-md:max-w-none items-center gap-2 rounded-xl border px-3 text-sm transition-colors",
                        value
                            ? "border-rose-300 bg-rose-50 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200 dark:hover:bg-rose-500/20"
                            : "border-dashed border-rose-300 bg-white text-muted hover:bg-rose-50/60 dark:bg-white/5 dark:hover:bg-white/10",
                        className,
                    )}
                >
                    {value && value === courierReason && <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span dir={dir} className="min-w-0 flex-1 truncate text-start">{value || t("intake.detail.pickReason")}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                sideOffset={6}
                collisionPadding={16}
                className="z-60 w-(--radix-popover-trigger-width) min-w-72 overflow-hidden rounded-2xl border border-(--card-border) bg-(--card-bg) p-0 text-foreground shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)]"
            >
                <label className="flex items-center gap-2 border-b border-(--card-border) px-3">
                    <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <input
                        autoFocus
                        dir={dir}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && shown.length === 1) { e.preventDefault(); pick(shown[0]); } }}
                        placeholder={t("intake.detail.searchReason")}
                        aria-label={t("intake.detail.searchReason")}
                        className="h-10 w-full bg-transparent text-sm shadow-none outline-none placeholder:text-muted-foreground focus:shadow-none! focus-visible:outline-none!"
                    />
                </label>
                <div role="listbox" aria-label={t("intake.detail.reason")} className="max-h-72 overflow-y-auto p-1">
                    {shown.length === 0 && (
                        <p className="px-3 py-4 text-center text-xs text-muted">{t("intake.detail.noReasonMatch")}</p>
                    )}
                    {shown.map((label) => {
                        const selected = label === value;
                        const fromCourier = label === courierReason;
                        return (
                            <button
                                key={label}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => pick(label)}
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                                    selected ? "bg-rose-50 font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-200" : "hover:bg-black/5 dark:hover:bg-white/5",
                                )}
                            >
                                <Check className={cn("h-4 w-4 shrink-0", selected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                                <span dir={dir} className="min-w-0 flex-1 truncate text-start">{label}</span>
                                {fromCourier && (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-foreground/5 px-2 py-0.5 text-[11px] font-semibold text-muted">
                                        <Truck className="h-3 w-3" aria-hidden="true" />
                                        {t("intake.detail.courierReason")}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </PopoverContent>
        </Popover>
    );
}
