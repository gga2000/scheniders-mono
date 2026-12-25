import { ADMIN_URL, PLATFORM_URL, storeUrl } from "../src/backend";
import { openShop } from "../src/shop";
import { expect, test } from "../src/test";

/** The browser tests refuse outside addresses themselves; a page opened by hand has only this rule (stack/outside-world.cjs). */
test("every app tells the browser to call this machine only", async ({ request }) => {
    const shop = await openShop();
    for (const address of [`${PLATFORM_URL}/login`, `${ADMIN_URL}/`, storeUrl(shop.slug)]) {
        const answer = await request.get(address);
        const rules = answer.headersArray().filter((header) => header.name.toLowerCase() === "content-security-policy").map((header) => header.value);
        expect(rules, address).toContainEqual(expect.stringMatching(/^default-src 'self' http:\/\/localhost:\*/));
    }
});
