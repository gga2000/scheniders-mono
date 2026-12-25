// Reads a page's block counts into what the merchant sees beside each block:
// the share of visits that reached it, the share of those that tapped it, and
// the one block where the page loses the most shoppers.

import type { SectionInstance } from "@scheniders/shared";
import { getManifestEntry } from "@/lib/sections-manifest";
import type { PageBlockNumbers } from "@/hooks/use-block-numbers";

/** Below this many visits one shopper moves the shares by points. */
export const ENOUGH_VISITS = 30;
/** A smaller loss (in points of all visits) is how every page thins out. */
const WORTH_SAYING = 10;

export interface BlockNumber {
    section: SectionInstance;
    /** Percent of visits; null when the block was not on the page then. */
    reached: number | null;
    /** Percent of the visits that reached it. */
    tapped: number;
}

export interface StopPoint {
    id: string;
    /** Percent of the shoppers who reached it and went no further. */
    left: number;
    /** Words and pictures may go lower. What sells stays where it is. */
    canMoveDown: boolean;
}

export interface PageReading {
    rows: BlockNumber[];
    stop: StopPoint | null;
    /** The counts were taken with the blocks in another order. */
    orderChanged: boolean;
}

/** A bar or window that floats over the page. It is on the screen wherever
 *  the shopper is, so reaching it says nothing and the store never counts it
 *  (RenderSection marks it, blocks-beacon leaves it out). */
export function floats(section: SectionInstance): boolean {
    const entry = getManifestEntry(section.type);
    if (!entry?.stickyWrapper) return entry?.overlay === true;
    const props = entry.schema.safeParse(section.base);
    return props.success && entry.stickyWrapper(props.data);
}

const percent = (part: number, whole: number): number =>
    whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;

export function readPage(sections: SectionInstance[], numbers: PageBlockNumbers): PageReading {
    const rows = sections.map((section): BlockNumber => {
        const n = numbers.blocks.get(section.id);
        return n
            ? { section, reached: percent(n.reached, numbers.visits), tapped: percent(n.tapped, n.reached) }
            : { section, reached: null, tapped: 0 };
    });

    const counted = rows.flatMap((r) => (r.section.enabled && r.reached !== null ? [{ ...r, reached: r.reached }] : []));
    const orderChanged = counted.some((r, i) => i > 0 && r.reached > counted[i - 1].reached + WORTH_SAYING);

    let stop: StopPoint | null = null;
    if (numbers.visits >= ENOUGH_VISITS && !orderChanged) {
        let most = WORTH_SAYING;
        for (const [i, next] of counted.slice(1).entries()) {
            const r = counted[i];
            const lost = r.reached - next.reached;
            // A shopper who tapped may have left for the product: that block works.
            if (lost < most || r.tapped >= percent(lost, r.reached)) continue;
            most = lost + 1;
            const kind = getManifestEntry(r.section.type)?.category;
            stop = {
                id: r.section.id,
                left: percent(lost, r.reached),
                canMoveDown: kind === "story" || kind === "content" || kind === "trust",
            };
        }
    }
    return { rows, stop, orderChanged };
}
