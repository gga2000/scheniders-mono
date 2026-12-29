// The three shops that can stand on the stage.

import { lookShopSlug } from "@scheniders/shared/look-shop";
import { publicEnv } from "@/lib/env-public";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import type { OrderingWay } from "@/lib/look-switch/ordering";
import { buildStorefrontUrl } from "@/lib/storefront-url";
import { keyedDoor, liveDoor, previewDoor } from "./shop-door";
import type { StagedShop } from "./shop-stage";
import type { ShopPlaces } from "./use-shop-walk";
import type { WornLook } from "./use-store-looks";

/** A shop whose product page takes the order has no order form of its own to
 *  open, a service is booked on its page, and with nothing to sell the form
 *  is an empty cart. */
const placesOf = (product: string | null, ordering: OrderingWay): ShopPlaces => ({
    home: "/",
    product,
    order: product && ordering === "cart" ? "/checkout" : null,
});

/** A look's preview shop. */
export function demoShop(look: WallLook, name: string, title: string): StagedShop {
    const url = buildStorefrontUrl({
        slug: lookShopSlug(look.id),
        rootDomain: publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN,
        hostname: window.location.host,
    });
    return {
        id: `demo-${look.id}`,
        door: previewDoor(url),
        fit: 0,
        name,
        title,
        pictured: look,
        places: placesOf(look.product_path, look.orders),
        booking: look.orders === "booking",
    };
}

/** The merchant's own shop, as its customers see it. */
export function ownShop(url: string, name: string, title: string, product: string | null, ordering: OrderingWay): StagedShop {
    return { id: "own", door: liveDoor(url), fit: 0, name, title, pictured: null, places: placesOf(product, ordering), booking: ordering === "booking" };
}

/** The merchant's own shop in a look, once the server has dressed it. */
export function dressedShop(look: WallLook, worn: WornLook | null, name: string, title: string, product: string | null): StagedShop {
    const ordering = worn?.reply.ordering ?? look.orders;
    return {
        id: `mine-${look.id}`,
        door: worn && keyedDoor(worn.reply.url),
        fit: worn?.fit ?? 0,
        name,
        title,
        pictured: null,
        places: placesOf(product, ordering),
        booking: ordering === "booking",
    };
}
