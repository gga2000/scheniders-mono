"use client";

import { Search } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";

/** Finds a product by its name or its code (searchShelf). */
export function ShelfSearch({ query, onChange }: { query: string; onChange: (query: string) => void }) {
    const { t } = useLanguage();
    return (
        <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 focus-within:border-foreground/40">
            <Search className="h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden />
            <input
                type="search"
                value={query}
                onChange={(e) => onChange(e.target.value)}
                placeholder={t("photos.search")}
                aria-label={t("photos.search")}
                className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none! placeholder:text-[var(--foreground-muted)]"
            />
        </label>
    );
}
