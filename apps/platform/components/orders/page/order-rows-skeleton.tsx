import type { FirstRow } from "@/lib/boot/first-rows";
import { cn } from "@/lib/utils";

/**
 * One loading outline, in the cards' own white and border. A fill of the
 * page's soft background at 20% could not be seen on prod.
 */
export const SKELETON_BLOCK = "animate-pulse bg-[var(--card-bg)] border border-[var(--card-border)]";

/** A line of text or a picture inside an outline. */
export const SKELETON_LINE = "rounded-lg bg-foreground/[0.06]";

/** The grey bars of one card outline. */
function CardOutline() {
    return (
        <>
            <div className="w-52 space-y-3">
                <div className={`${SKELETON_LINE} h-5 w-36`} />
                <div className={`${SKELETON_LINE} h-6 w-28`} />
                <div className={`${SKELETON_LINE} h-5 w-44`} />
            </div>
            <div className="hidden flex-1 items-center gap-3 md:flex">
                <div className={`${SKELETON_LINE} h-12 w-12 rounded-xl`} />
                <div className={`${SKELETON_LINE} h-7 w-32`} />
            </div>
            <div className={`${SKELETON_LINE} hidden h-7 w-28 lg:block`} />
            <div className={`${SKELETON_LINE} hidden h-20 w-[280px] rounded-2xl lg:block`} />
        </>
    );
}

/**
 * One line of an order's text (lib/boot/first-rows.ts) in an opening outline.
 * The head script writes the text before React is here, so the line is given to
 * React as content it does not own: it keeps what it finds. `dir="auto"` where
 * a long Arabic text may be cut, so it loses its end and not its first word.
 */
function FirstOrderLine({ field, className, dir }: { field: keyof FirstRow; className: string; dir?: "auto" }) {
    return (
        <div
            data-line={field}
            dir={dir}
            className={cn("max-w-full truncate text-left", className)}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: "" }}
        />
    );
}

/** An order's text, each line where its card has it. The photo and the buttons stay grey. */
function FirstOrderText() {
    return (
        <>
            <div className="w-52 space-y-3">
                <FirstOrderLine field="name" dir="auto" className="text-[17px] font-bold leading-6 tracking-tight" />
                <FirstOrderLine field="id" className="font-mono text-sm font-bold text-muted" />
                <div className="flex items-center gap-2 text-xs">
                    <FirstOrderLine field="date" className="font-semibold text-foreground/80" />
                    <FirstOrderLine field="time" className="font-mono text-muted" />
                    <FirstOrderLine field="age" className="font-bold text-muted" />
                </div>
            </div>
            <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
                <div className={`${SKELETON_LINE} h-12 w-12 shrink-0 rounded-xl`} />
                <div className="flex min-w-0 flex-col gap-1">
                    <FirstOrderLine field="products" dir="auto" className="text-sm font-medium" />
                    <FirstOrderLine field="phone" className="font-mono text-[15px]" />
                    <FirstOrderLine field="place" dir="auto" className="text-[13px] text-muted" />
                </div>
            </div>
            <FirstOrderLine field="total" className="hidden shrink-0 text-[22px] font-bold leading-tight tracking-tight tabular-nums lg:block" />
            {/* Below 1280 px an order's phone number needs the room of the grey buttons. */}
            <div className={`${SKELETON_LINE} hidden h-20 w-[280px] shrink-0 rounded-2xl xl:block`} />
        </>
    );
}

/**
 * Card outlines where the orders will land while they load (board O3). Same
 * spots as the cards or table rows, so nothing jumps when the list arrives;
 * the cards themselves are unchanged.
 */
export function OrderRowsSkeleton({ variant, firstOrders = false }: {
    variant: "cards" | "table";
    /** The page is opening: the outlines take the first orders' text (usePaintFirstOrders). */
    firstOrders?: boolean;
}) {
    return (
        <div className="space-y-3" aria-busy="true" aria-live="polite">
            {[0, 1, 2, 3].map(i => (
                <div
                    key={i}
                    data-first-order={firstOrders ? "" : undefined}
                    // The script marks an outline it has filled; React never sets that mark.
                    suppressHydrationWarning={firstOrders}
                    className={variant === "cards"
                        ? `data-filled:animate-none flex h-[150px] w-full items-center gap-8 rounded-[20px] px-12 ${SKELETON_BLOCK}`
                        : `flex h-12 w-full items-center gap-8 rounded-xl px-6 ${SKELETON_BLOCK}`}
                >
                    {variant === "cards" && firstOrders ? (
                        // The grey bars are the outline as it always was; the script's mark on
                        // the card swaps them for the order's text. Neither wrapper is a box.
                        <>
                            <div className="contents in-data-filled:hidden"><CardOutline /></div>
                            <div className="hidden in-data-filled:contents"><FirstOrderText /></div>
                        </>
                    ) : variant === "cards" ? (
                        <CardOutline />
                    ) : (
                        [28, 36, 24, 44, 20].map((w, col) => (
                            <div key={col} className={`${SKELETON_LINE} h-4 flex-1`} style={{ maxWidth: `${w * 4}px` }} />
                        ))
                    )}
                </div>
            ))}
        </div>
    );
}
