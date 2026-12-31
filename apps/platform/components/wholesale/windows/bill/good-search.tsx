"use client";

import { useState, type FocusEvent } from "react";
import { PackagePlus, Search, ShoppingBag } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { useLanguage } from "@/hooks/use-language";
import { goodKey, goodName } from "@/lib/wholesale/goods";
import type { Good } from "@/lib/wholesale/schemas";
import { piecesText } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { GoodPhoto } from "../../good-photo";
import { CARD, FIELD } from "../../look";

const SHOWN = 8;
const ROW = "flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2 text-start hover:bg-foreground/[0.04]";

interface GoodSearchProps {
    goods: readonly Good[];
    placeholder: string;
    /** What the paper calls it: the search starts from it. */
    start?: string;
    autoFocus?: boolean;
    onGood: (good: Good) => void;
    onNew: (name: string) => void;
    onOther: (name: string) => void;
    onClose?: () => void;
}

/** Finds one of his goods; or takes what he wrote as a new product, or as something that came on the bill and is not sold. */
export function GoodSearch({ goods, placeholder, start = "", autoFocus, onGood, onNew, onOther, onClose }: GoodSearchProps) {
    const { t } = useLanguage();
    const [typed, setTyped] = useState("");
    const [shown, setShown] = useState(!!autoFocus);
    const asked = normalizeArabic(typed).trim().split(/\s+/);
    const found = goods.filter((good) => asked.every((word) => normalizeArabic(`${goodName(good)} ${good.short_name ?? ""}`).includes(word)));
    const name = typed.trim() || start;
    const pick = (act: () => void) => {
        setTyped("");
        setShown(false);
        act();
    };
    const leave = (e: FocusEvent<HTMLDivElement>) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setShown(false);
        onClose?.();
    };
    return (
        <div className="min-w-0 flex-1" onBlur={leave}>
            <label className="relative block">
                <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input type="text" dir="auto" autoComplete="off" autoFocus={autoFocus} value={typed} placeholder={placeholder} aria-label={placeholder} onFocus={() => setShown(true)} onChange={(e) => { setTyped(e.target.value); setShown(true); }} className={cn(FIELD, "min-h-[60px] rounded-[18px] ps-11")} />
            </label>
            {shown && (goods.length > 0 || name) && (
                // Pressing a row must not take the cursor out of the field first: that would close the rows under the finger.
                <ul onPointerDown={(e) => e.preventDefault()} className={cn(CARD, "mt-2 max-h-[46dvh] divide-y divide-(--card-border) overflow-y-auto overscroll-contain rounded-[18px]")}>
                    {found.slice(0, SHOWN).map((good) => (
                        <li key={goodKey(good)}>
                            <button type="button" onClick={() => pick(() => onGood(good))} className={ROW}>
                                <GoodPhoto src={good.image} size={42} />
                                <span className="min-w-0 flex-1">
                                    <bdi className="block truncate text-base font-bold text-foreground">{goodName(good)}</bdi>
                                    <span className="block truncate text-sm font-medium text-muted-foreground [unicode-bidi:plaintext]">{good.free > 0 ? piecesText(t, good.free) : t("wholesale.goods.empty")}{good.cost !== null && `${t("wholesale.comma")}${t("wholesale.bill.costNow", { amount: formatCount(good.cost) })}`}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                    {name && (
                        <>
                            <li><button type="button" onClick={() => pick(() => onNew(name))} className={ROW}><PackagePlus className="size-5 shrink-0 text-[#1a7440] dark:text-[#6fd39a]" aria-hidden="true" /><span className="min-w-0 truncate font-bold text-foreground [unicode-bidi:plaintext]">{t("wholesale.bill.addNew", { name })}</span></button></li>
                            <li><button type="button" onClick={() => pick(() => onOther(name))} className={ROW}><ShoppingBag className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 truncate font-semibold text-foreground [unicode-bidi:plaintext]">{t("wholesale.bill.addOther", { name })}</span></button></li>
                        </>
                    )}
                </ul>
            )}
        </div>
    );
}
