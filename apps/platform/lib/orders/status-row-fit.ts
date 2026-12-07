/**
 * How many of the Orders status chips stay on the one-line row (desktop),
 * leading chips first. The «المزيد» toggle always sits at the end, so its
 * width is reserved before any chip is placed. A chip with no width (a
 * group that rendered nothing, such as the Prime queues of a shop without
 * Prime) takes no gap either.
 */
export function statusRowFit(
    widths: readonly number[],
    available: number,
    gap: number,
    reserve: number,
): number {
    let used = reserve;
    for (let i = 0; i < widths.length; i++) {
        const w = widths[i];
        if (w <= 0) continue;
        const next = used + gap + w;
        if (next > available) return i;
        used = next;
    }
    return widths.length;
}
