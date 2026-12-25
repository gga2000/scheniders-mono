import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isBusinessTypeId, packIdFor } from "@/lib/business-types";
import { signupShopLooks } from "@/lib/signup-shop-looks";

/*
 * usefermi.com is a plain file: its sign-up sheet draws the owner's shop from
 * photos and words typed into it. This holds them to what a new shop of that
 * kind really opens on, and to the photos the sign-up page shows next.
 */

const landing = readFileSync(join(__dirname, "../../storefront/public/landing/index.html"), "utf8");
const typed = (pattern: RegExp) => {
    const found = pattern.exec(landing)?.[1];
    if (found === undefined) throw new Error(`not in the landing page: ${pattern}`);
    return found;
};

const looks = signupShopLooks("usefermi.com");
const root = typed(/var PACKS='([^']+)'/);
const drawn = [...typed(/var LOOKS=\{([^}]*)\}/).matchAll(/(\w+):\['([^']+)','([^']+)'\]/g)].map(([, id, photo, words]) => ({ id, photo: root + photo, words }));
const offered = [...typed(/id="types">([\s\S]*?)<\/div>/).matchAll(/data-id="(\w+)"/g)].map(([, id]) => id);

describe("the shop drawn on usefermi.com", () => {
    it("has a look for every kind of shop the sheet offers", () => {
        expect(offered.length).toBeGreaterThan(0);
        expect(offered.every(isBusinessTypeId)).toBe(true);
        expect(drawn.map(({ id }) => id).sort()).toEqual([...offered].sort());
    });

    it.each(drawn)("$id: the photo and the words a new shop opens on", ({ id, photo, words }) => {
        const real = looks[packIdFor([id]) ?? ""];
        expect({ photo, words }).toEqual({ photo: real?.photo, words: real?.headline.ar });
    });
});

describe("the looks beside the sign-up form", () => {
    it("every kind of shop has a photo, words and four example products with photos of their own", () => {
        for (const look of Object.values(looks)) {
            expect(look.photo).toMatch(/^https:\/\/.+\.webp$/);
            expect(look.headline.ar).toBeTruthy();
            expect(look.button.ar).toBeTruthy();
            expect(look.products).toHaveLength(4);
            expect(new Set(look.products.map((product) => product.photo)).size).toBe(4);
        }
        expect(looks.fashion?.products[0]?.photo).toBe("https://usefermi.com/example-products/fashion-1-main.webp");
    });
});
