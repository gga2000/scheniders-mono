"use client";

import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { useLanguage } from "@/hooks/use-language";
import { LONGEST_NAME } from "@/lib/wholesale/bill-draft";
import { cn } from "@/lib/utils";
import { CHOICE, FIELD } from "./look";

const SHOWN = 5;

/** Who he owes. The ones he wrote before stand under it, so one name is not written two ways. */
export function SupplierField({ id, value, known, placeholder, onChange }: { id: string; value: string; known: readonly string[]; placeholder: string; onChange: (name: string) => void }) {
    const { t } = useLanguage();
    const typed = normalizeArabic(value).trim();
    const near = known.includes(value.trim()) ? [] : known.filter((name) => normalizeArabic(name).includes(typed)).slice(0, SHOWN);
    return (
        <div className="grid gap-2">
            <input id={id} dir="auto" autoComplete="off" maxLength={LONGEST_NAME} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={FIELD} />
            {near.length > 0 && (
                <ul aria-label={t("wholesale.owe.known")} className="flex flex-wrap gap-1.5">
                    {near.map((name) => <li key={name} className="min-w-0"><button type="button" onClick={() => onChange(name)} className={cn(CHOICE, "max-w-full px-3")}><bdi className="truncate">{name}</bdi></button></li>)}
                </ul>
            )}
        </div>
    );
}
