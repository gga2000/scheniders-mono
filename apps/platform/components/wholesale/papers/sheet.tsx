import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { PAPER } from "@/lib/wholesale/paper-words";
import { formatCount } from "@/lib/utils";
import { PAPER_CSS } from "./paper.css";

/** One paper on the table: right to left like every printed document, whatever side the app reads from. */
export function Sheet({ ref, className, crossed, children }: { ref?: Ref<HTMLDivElement>; className?: string; crossed?: string | false; children: ReactNode }) {
    return (
        <>
            <style href="wholesale-paper" precedence="default">{PAPER_CSS}</style>
            <div ref={ref} dir="rtl" lang="ar" className={cn("wsp shadow-[0_10px_26px_#5a3a1433] [--wsp-body:var(--font-geist-sans),var(--font-fermi-display)] [--wsp-face:var(--font-fermi-digits),var(--font-fermi-display)]", className, crossed && "is-void")}>
                {children}
                {crossed && <b className="wsp-void">{crossed}</b>}
            </div>
        </>
    );
}

export const money = (value: number) => <bdi dir="ltr">{formatCount(value)}</bdi>;

/** Whose paper it is, what it is, and its day. */
export function SheetHead({ merchant, title, day }: { merchant: string; title?: string; day: string }) {
    return (
        <div className="wsp-head">
            <h2>{merchant}</h2>
            <div className="wsp-no">{title && <b>{title}</b>}<bdi dir="ltr">{day}</bdi></div>
        </div>
    );
}

/** «الباقي 1,430,000», «إلك عدنا 40,000», «حسابك صافي». */
export function standing(balance: number): { words: string; amount: number | null } {
    return balance === 0 ? { words: PAPER.clean, amount: null } : balance < 0 ? { words: PAPER.his, amount: -balance } : { words: PAPER.left, amount: balance };
}
