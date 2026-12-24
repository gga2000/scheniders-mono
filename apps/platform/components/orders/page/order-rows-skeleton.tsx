/**
 * One loading outline, in the cards' own white and border. A fill of the
 * page's soft background at 20% could not be seen on prod.
 */
export const SKELETON_BLOCK = "animate-pulse bg-[var(--card-bg)] border border-[var(--card-border)]";

/** A line of text or a picture inside an outline. */
export const SKELETON_LINE = "rounded-lg bg-foreground/[0.06]";

/**
 * Card outlines where the orders will land while they load (board O3). Same
 * spots as the cards or table rows, so nothing jumps when the list arrives;
 * the cards themselves are unchanged.
 */

export function OrderRowsSkeleton({ variant }: { variant: "cards" | "table" }) {
    return (
        <div className="space-y-3" aria-busy="true" aria-live="polite">
            {[0, 1, 2, 3].map(i => (
                <div
                    key={i}
                    className={variant === "cards"
                        ? `flex h-[150px] w-full items-center gap-8 rounded-[20px] px-12 ${SKELETON_BLOCK}`
                        : `flex h-12 w-full items-center gap-8 rounded-xl px-6 ${SKELETON_BLOCK}`}
                >
                    {variant === "cards" ? (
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
