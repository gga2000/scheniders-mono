import type { ReactNode } from "react";
import { PHONE_DISPLAY } from "@/components/mobile/shell/phone-look";
import { cn } from "@/lib/utils";

const CHIP = "shrink-0 rounded-full bg-foreground/[0.08] px-2 text-[13px] font-bold leading-[21px] tabular-nums text-foreground";
const ROUND = "relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95";

/** How each part of the card looks. An order wears these, and so does its outline while the list is on its way. */
export const ORDER_CARD = {
    photo: "relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[18px] bg-foreground/[0.06] text-(--foreground-muted) max-[374px]:w-14",
    name: "min-w-0 truncate text-[18px] font-bold leading-6 text-foreground",
    amount: "shrink-0 text-[18px] font-extrabold leading-6 tabular-nums",
    product: "truncate",
    chip: CHIP,
    place: "truncate",
    number: "tabular-nums",
    status: "relative z-10 inline-flex h-12 min-w-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold active:scale-95",
    call: `${ROUND} bg-foreground/[0.07] text-foreground`,
    whatsapp: `${ROUND} bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300`,
    contacts: "absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-[12px] font-bold leading-none tabular-nums text-background",
} as const;

type Part = "photo" | "name" | "amount" | "product" | "age" | "place" | "number" | "marks" | "status" | "reach";

/**
 * The phone's order card: who and how much, what and since when, where to and
 * its number, then where it stands and the ways to reach the customer. What is
 * special about it stands beside its status, or over it when both do not fit.
 */
export function OrderCardFrame({ photo, name, amount, product, age, place, number, marks, status, reach, dir, children }: Record<Part, ReactNode> & { dir?: "rtl" | "ltr"; children?: ReactNode }) {
    return (
        <article dir={dir} className="relative flex flex-col gap-3 rounded-[26px] bg-(--card-bg) p-3.5 pb-3 max-[374px]:px-3">
            <div className="flex items-center gap-3">
                {photo}
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-3">
                        <h3 className="flex min-w-0 flex-1">{name}</h3>
                        {amount}
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 text-[15px] leading-[22px]">
                        <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-foreground">{product}</span>
                        <span className="shrink-0 text-[14px] text-(--foreground-muted)">{age}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 text-[14px] leading-[21px] text-(--foreground-muted)">
                        <span className="flex min-w-0 flex-1">{place}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[13px]">{number}</span>
                    </div>
                </div>
            </div>
            <div className="flex items-end gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap-reverse items-center gap-2">{status}{marks}</div>
                {reach}
            </div>
            {children}
        </article>
    );
}

/** The row of an order's marks. */
export function OrderCardMarks({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn("flex flex-wrap gap-1.5", className)}>{children}</div>;
}

export const DAY_HEADING = {
    name: cn(PHONE_DISPLAY, "min-w-0 truncate text-[19px] font-bold leading-7 text-foreground"),
    count: "shrink-0 text-[14px] text-(--foreground-muted)",
};

/** The line over the orders of one day. */
export function DayHeadingFrame({ name, count }: { name: ReactNode; count: ReactNode }) {
    return <div className="flex items-baseline justify-between gap-3 px-1.5 pt-2">{name}{count}</div>;
}
