import type { PhotoGroup, PhotoTile, PhotoTry } from "./edit-groups";
import type { PhotoSet } from "./photo-sets";
import type { ShelfProduct } from "./shelf";

/**
 * What to do next with the photos of each product, and which finished photos
 * wait for a choice: single ones (edit-groups.ts) and sittings (photo-sets.ts)
 * in one line. Pure rules, for the photo page.
 */

/** In the order the list shows them, but for `shoot`, `make` and `done`, which go by what sells. */
export type NextStep = "choose" | "failed" | "working" | "shoot" | "make" | "done";

const PLACE: Record<NextStep, number> = { choose: 0, failed: 1, working: 2, shoot: 3, make: 4, done: 5 };

export interface NextProduct {
    product: ShelfProduct;
    step: NextStep;
}

interface Made {
    groups: readonly PhotoGroup[];
    sets: readonly PhotoSet[];
}

const stateOfSet = (set: PhotoSet): PhotoGroup["state"] => (set.ready > 0 ? "ready" : set.working > 0 ? "working" : "failed");
const STEP_OF = { ready: "choose", working: "working", failed: "failed" } as const satisfies Record<PhotoGroup["state"], NextStep>;

/** The products with their next step: what waits for the merchant first, then what sells most. */
export function nextSteps(products: readonly ShelfProduct[], { groups, sets }: Made, inUse: readonly PhotoTry[], sold: (productId: string) => number): NextProduct[] {
    const open = new Map<string, NextStep>();
    for (const [productId, state] of [...groups.map((group) => [group.productId, group.state] as const), ...sets.map((set) => [set.productId, stateOfSet(set)] as const)]) {
        const step = STEP_OF[state];
        const known = open.get(productId);
        if (!known || PLACE[step] < PLACE[known]) open.set(productId, step);
    }
    const professional = new Set(inUse.map((row) => row.product_id));
    const stepOf = ({ id, imageUrl }: ShelfProduct): NextStep => open.get(id) ?? (!imageUrl ? "shoot" : professional.has(id) ? "done" : "make");
    return products
        .map((product) => ({ product, step: stepOf(product) }))
        .sort((a, b) => PLACE[a.step] - PLACE[b.step] || sold(b.product.id) - sold(a.product.id));
}

/** Every product that has a photo, by its main one: what a new look can be made of, the best sellers first. */
export function mainPhotos(products: readonly ShelfProduct[], { groups, sets }: Made, sold: (productId: string) => number): PhotoTile[] {
    const state = new Map<string, "working" | "ready">();
    for (const set of sets) {
        const now = stateOfSet(set);
        if (now !== "failed") state.set(set.productId, now);
    }
    for (const group of groups) if (group.state !== "failed" && !state.has(group.productId)) state.set(group.productId, group.state);
    return products
        .flatMap((product): PhotoTile[] => (product.imageUrl ? [{ key: `${product.id} ${product.imageUrl}`, product, photo: product.imageUrl, state: state.get(product.id) ?? null, from: null }] : []))
        .sort((a, b) => sold(b.product.id) - sold(a.product.id));
}

/** Finished photos that are decided together. */
export interface ToChoose {
    kind: "one" | "set";
    key: string;
    productId: string;
    /** To show it by: its latest photo. */
    url: string;
    since: number;
}

/** Everything that waits for a choice, the first to come back first. */
export function toChoose({ groups, sets }: Made): ToChoose[] {
    const ones = groups.flatMap((group): ToChoose[] => {
        const latest = group.ready.at(-1);
        return latest ? [{ kind: "one", key: group.key, productId: group.productId, url: latest.result_url, since: group.since }] : [];
    });
    const sittings = sets.flatMap((set): ToChoose[] => {
        const url = set.photos.find((photo) => photo.url)?.url;
        return url ? [{ kind: "set", key: set.id, productId: set.productId, url, since: set.photos[0].createdAt }] : [];
    });
    return [...ones, ...sittings].sort((a, b) => a.since - b.since);
}

/** The one after `key` in the line, from the front again after the last. Null when it is the only one. */
export function nextToChoose(line: readonly ToChoose[], key: string): ToChoose | null {
    const place = line.findIndex((one) => one.key === key);
    const rest = [...line.slice(place + 1), ...line.slice(0, Math.max(0, place))];
    return rest[0] ?? null;
}

/** The kind of page a product's new photos are on: the finished ones first. Null when it has none. */
export function openedAs(productId: string, { groups, sets }: Made): ToChoose["kind"] | null {
    const group = groups.find((one) => one.productId === productId);
    const set = sets.find((one) => one.productId === productId);
    if (group && set) return PLACE[STEP_OF[stateOfSet(set)]] <= PLACE[STEP_OF[group.state]] ? "set" : "one";
    return set ? "set" : group ? "one" : null;
}
