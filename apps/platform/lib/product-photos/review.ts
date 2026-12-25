import type { PhotoGroup, ReadyTry } from "./edit-groups";
import type { PhotoLook } from "./looks";
import type { PhotoSet } from "./photo-sets";

/** One finished photo on the page where many products are decided at once. */
export interface ReviewPhoto {
    id: string;
    url: string;
    look: PhotoLook;
    words: string | null;
    inSet: boolean;
    /** Ticked to begin with: all of a set, and the latest try of a photo made alone. */
    first: boolean;
    /** The try itself, where it was made alone. */
    single: ReadyTry | null;
}

/** The finished photos of a product that are decided together. */
export interface ReviewRow {
    key: string;
    productId: string;
    original: string;
    /** Null for a photo made alone. */
    set: PhotoSet | null;
    photos: readonly ReviewPhoto[];
}

/** Every product with finished photos, the first to come back first. Those still being made come in later. */
export function reviewed({ groups, sets }: { groups: readonly PhotoGroup[]; sets: readonly PhotoSet[] }): ReviewRow[] {
    const alone = groups
        .filter((group) => group.ready.length > 0)
        .map((group): ReviewRow & { since: number } => ({
            key: group.key,
            productId: group.productId,
            original: group.original,
            set: null,
            photos: group.ready.map((one, place) => ({ id: one.id, url: one.result_url, look: one.look, words: null, inSet: false, first: place === group.ready.length - 1, single: one })),
            since: group.since,
        }));
    const together = sets
        .filter((set) => set.ready > 0)
        .map((set): ReviewRow & { since: number } => ({
            key: set.id,
            productId: set.productId,
            original: set.original,
            set,
            photos: set.photos.flatMap(({ id, url, look, words, inSet }) => (url ? [{ id, url, look, words, inSet, first: true, single: null }] : [])),
            since: set.photos[0].createdAt,
        }));
    return [...alone, ...together].sort((a, b) => a.since - b.since);
}
