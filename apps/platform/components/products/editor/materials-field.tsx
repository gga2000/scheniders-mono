"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import {
    isMaterial,
    MATERIAL_IDS,
    materialName,
    readWorksOn,
    workedOnName,
    writeWorksOn,
    type WorkedOn,
} from "@scheniders/shared/works-on";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

const CHIP = "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors";
const PICKED = "border-[var(--ink)] bg-[var(--ink)] text-white";

/**
 * The materials a tool works on: one tap each, and a box for any other. The store shows them on the product page as
 * samples (works_on). Kept as one line of words (works-on.ts), so the detail stays a plain text one.
 */
export function MaterialsField({
    name,
    value,
    onSave,
    onClear,
}: {
    name: string;
    value: unknown;
    onSave: (v: { ar: string; en: string }) => void;
    onClear: () => void;
}) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const saved = (value ?? {}) as Record<string, string>;
    const list = readWorksOn(saved.ar || saved.en || "");
    const [text, setText] = useState("");

    const write = (next: WorkedOn[]) => {
        if (next.length > 0) onSave({ ar: writeWorksOn(next, "ar"), en: writeWorksOn(next, "en") });
        else onClear();
    };
    /** One material or a pasted list of them; one that is there already stays once. */
    const add = (typed: string) => {
        setText("");
        const more = readWorksOn(typed);
        if (more.length > 0) write(readWorksOn(writeWorksOn([...list, ...more], "ar")));
    };
    const others = list.filter((one) => !MATERIAL_IDS.some((id) => isMaterial(one, id)));

    return (
        <div className="space-y-2" data-materials>
            <span className="block text-sm font-medium text-foreground">{name}</span>
            <div role="group" aria-label={name} className="flex flex-wrap gap-2">
                {MATERIAL_IDS.map((id) => {
                    const picked = list.some((one) => isMaterial(one, id));
                    return (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => (picked ? write(list.filter((one) => !isMaterial(one, id))) : add(materialName(id, "ar")))}
                            className={cn(CHIP, picked ? PICKED : "border-[var(--card-border)] text-foreground hover:bg-[var(--background)]")}
                        >
                            {picked && <Check aria-hidden className="size-3.5" />}
                            {materialName(id, language)}
                        </button>
                    );
                })}
                {others.map((one) => {
                    const label = workedOnName(one, language);
                    return (
                        <button
                            key={one.said}
                            type="button"
                            aria-label={`${t("attributes.value.clear")} ${label}`}
                            onClick={() => write(list.filter((other) => other !== one))}
                            className={cn(CHIP, PICKED)}
                        >
                            <bdi>{label}</bdi>
                            <X aria-hidden className="size-3.5" />
                        </button>
                    );
                })}
            </div>
            <input
                dir="auto"
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-left text-sm focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                value={text}
                placeholder={t("attributes.works.placeholder")}
                aria-label={`${name}: ${t("attributes.works.placeholder")}`}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    add(text);
                }}
                // Typed and left is meant: it waits for «احفظ» like any other field. Another window is not leaving.
                onBlur={(e) => document.activeElement !== e.currentTarget && add(text)}
            />
            <p dir={textDir} className="text-left text-xs text-muted">
                {t("attributes.works.help")}
            </p>
        </div>
    );
}
