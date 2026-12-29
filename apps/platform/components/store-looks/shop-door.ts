import { quietUrl } from "@/lib/storefront-url";

/** A shop to stand in a frame: how to reach a page of it, and which page an
 *  address inside it is. */
export interface ShopDoor {
    /** The absolute address that opens the shop on `path` ("/", "/products/…"). */
    to: (path: string) => string;
    /** The path a shop says it shows, as this app knows it: on a local machine
     *  a shop's addresses start with its own name ("/s/shop/products/…"). */
    pathOf: (shown: string) => string;
}

/** "/s/shop/" → "/s/shop", "/" → "". */
const baseOf = (path: string) => path.replace(/\/$/, "");

const pathIn = (base: string) => (shown: string) => (base && shown.startsWith(base) ? shown.slice(base.length) : shown) || "/";

/** A preview shop: open to anyone, and nothing in it is counted. */
export function previewDoor(shopUrl: string): ShopDoor {
    const base = baseOf(shopUrl);
    return { to: (path) => base + path, pathOf: pathIn(baseOf(new URL(shopUrl).pathname)) };
}

/** The shop as its customers see it, looked at by its merchant. */
export function liveDoor(shopUrl: string): ShopDoor {
    const door = previewDoor(shopUrl);
    return { ...door, to: (path) => quietUrl(door.to(path)) };
}

/** A shop that opens with a key (lib/look-switch/shop.ts, keyedLink): the link
 *  carries the page to land on as `to`. */
export function keyedDoor(link: string): ShopDoor {
    const base = baseOf(new URL(link).searchParams.get("to") ?? "/");
    return {
        to: (path) => {
            const url = new URL(link);
            url.searchParams.set("to", base + path);
            return url.toString();
        },
        pathOf: pathIn(base),
    };
}
