/**
 * The soft pulse around a card that waits for an answer from the shop. Only
 * its opacity moves, and with "less motion" on it stays as a still ring; it
 * also holds still while someone is answering. Put it straight inside the
 * card's own `relative` box; it takes the box's corners.
 */
export function NeedsYouRing() {
    return (
        <span
            aria-hidden="true"
            data-needs-you=""
            className="pointer-events-none absolute inset-0 z-20 animate-attention rounded-[inherit] shadow-[inset_0_0_0_2px_#f43f5e,inset_0_0_0_6px_rgb(244_63_94/0.14)] [:has([data-shopper-band=answering])>&]:animate-none"
        />
    );
}
