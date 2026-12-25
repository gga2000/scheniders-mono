import { exampleProductsFor } from "@scheniders/shared";
import { BUSINESS_TYPES } from "@/lib/business-types";
import type { ShopLook, ShopLooks } from "@/lib/signup-draft";
import { getContentPack } from "@/lib/store-templates/content-packs";
import { packStarterPhotos } from "@/lib/store-templates/pack-starter-photos";
import { SIGNATURE_STARTER_PHOTOS } from "@/lib/store-templates/scheniders-signature";

/**
 * What a new shop of each kind opens on: its first photo, its first words and
 * the example products it shows until it has its own. Built on the server for
 * the sign-up page from the same packs the sign-up seeds, so the shop drawn
 * beside the form is the shop its owner gets, and none of the packs travel to
 * the browser.
 */
export function signupShopLooks(rootDomain: string): ShopLooks {
    const looks: Record<string, ShopLook> = {};
    for (const packId of new Set(BUSINESS_TYPES.map((type) => type.pack_id))) {
        const pack = getContentPack(packId);
        if (!pack) continue;
        looks[packId] = {
            photo: packStarterPhotos(packId)?.hero ?? SIGNATURE_STARTER_PHOTOS.hero,
            headline: pack.hero.headline_i18n,
            sub: pack.hero.sub_i18n,
            button: pack.hero.cta_label_i18n,
            products: exampleProductsFor(packId).map((product) => ({
                name: product.name_i18n,
                price: product.price,
                photo: `https://${rootDomain}${product.image_url}`,
            })),
        };
    }
    return looks;
}
