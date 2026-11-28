"use client";

import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@scheniders/ui/dropdown-menu";
import { useLanguage } from "@/hooks/use-language";
import { setNavAccent, useNavAccent } from "@/hooks/use-nav-accent";
import { parseNavAccent, type NavAccent } from "@/lib/nav-accent";

// Each choice shows its colour on the sidebar's dark ground, as it will look there.
const OPTIONS: ReadonlyArray<{ value: NavAccent; labelKey: string; swatch: string }> = [
    { value: "fermi", labelKey: "header.more.accent.fermi", swatch: "bg-[#E5243B]" },
    { value: "neon", labelKey: "header.more.accent.neon", swatch: "bg-[#EFFF00]" },
];

/** The sidebar accent, picked under the light/dark switch in the top bar's «المظهر» menu. */
export function NavAccentPicker() {
    const accent = useNavAccent();
    const { t } = useLanguage();

    return (
        <DropdownMenuRadioGroup
            value={accent}
            onValueChange={(value) => setNavAccent(parseNavAccent(value))}
            aria-label={t("header.more.accent")}
        >
            {OPTIONS.map((option) => (
                <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}
                    // Keep the menu open, like the switches above and below.
                    onSelect={(e) => e.preventDefault()}
                    className="gap-2.5 cursor-pointer"
                >
                    <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-md bg-[#1E1E1E]">
                        <span className={`h-2 w-2 rounded-[2px] ${option.swatch}`} />
                    </span>
                    <span className="text-sm">{t(option.labelKey)}</span>
                </DropdownMenuRadioItem>
            ))}
        </DropdownMenuRadioGroup>
    );
}
