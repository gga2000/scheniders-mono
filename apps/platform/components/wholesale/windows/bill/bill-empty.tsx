import type { ComponentType } from "react";
import { ReceiptText, Store, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CARD, DISPLAY } from "../../look";

const PARTS: { icon: ComponentType<{ className?: string }>; words: string; before?: string; look: string }[] = [
    { icon: ReceiptText, words: "wholesale.bill.partPaper", look: "bg-[#f1ebdf] text-[#1d1715]" },
    { icon: Truck, words: "wholesale.bill.partWay", before: "+", look: "bg-[#1d1715] text-white dark:bg-[#3a322c]" },
    { icon: Store, words: "wholesale.bill.landed", before: "=", look: "bg-[#d91f36] text-white" },
];

/** A bill with nothing on it yet: what it will tell him, and how to start. */
export function BillEmpty() {
    const { t } = useLanguage();
    return (
        <div className={cn(CARD, "grid flex-1 place-content-center gap-7 px-5 py-12")}>
            <ul className="flex items-start justify-center gap-3 max-md:gap-1.5">
                {PARTS.map(({ icon: Icon, words, before, look }) => (
                    <li key={words} className="flex items-start gap-3 max-md:gap-1.5">
                        {before && <span aria-hidden="true" className={cn("grid h-24 place-items-center text-[34px] font-bold text-muted-foreground max-md:h-[72px]", DISPLAY)}>{before}</span>}
                        <span className="grid w-28 justify-items-center gap-2.5 max-md:w-[84px]">
                            <span className={cn("grid size-24 place-items-center rounded-[26px] max-md:size-[72px] max-md:rounded-[20px]", look)}><Icon className="size-10 max-md:size-8" aria-hidden="true" /></span>
                            <b className={cn("text-center text-[17px] leading-snug text-foreground max-md:text-[15px]", DISPLAY)}>{t(words)}</b>
                        </span>
                    </li>
                ))}
            </ul>
            <p className="max-w-[44ch] justify-self-center text-balance text-center text-base font-medium leading-relaxed text-muted-foreground">{t("wholesale.bill.empty")}</p>
        </div>
    );
}
