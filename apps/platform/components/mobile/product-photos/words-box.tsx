"use client";

import { useLanguage } from "@/hooks/use-language";
import { WORDS_MAX } from "@/lib/product-photos/looks";

interface WordsBoxProps {
    id: string;
    label: string;
    /** Under the box. */
    under?: string;
    value: string;
    onChange: (value: string) => void;
}

/** A place in the merchant's own words. */
export function WordsBox({ id, label, under, value, onChange }: WordsBoxProps) {
    const { t } = useLanguage();
    return (
        <div className="space-y-2">
            <label htmlFor={id} className="block text-base font-bold text-foreground">{label}</label>
            <textarea
                id={id}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                maxLength={WORDS_MAX}
                rows={2}
                dir="auto"
                placeholder={t("photos.set.wordsHint")}
                className="block w-full resize-none rounded-2xl border border-foreground/15 bg-[var(--card-bg)] px-4 py-3 text-base leading-relaxed text-foreground outline-none! placeholder:text-[var(--foreground-muted)] focus:border-foreground/50"
            />
            {under && <p className="text-[13px] leading-relaxed text-[var(--foreground-muted)]">{under}</p>}
        </div>
    );
}
