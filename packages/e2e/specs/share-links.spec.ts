import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { db, rows, storeUrl } from "../src/backend";
import { addProduct, changeStore, openShop } from "../src/shop";
import { expect, test } from "../src/test";

/** A picture of pure noise, so it stays as heavy as a badly exported photo: about 3 MB at 1,000 px. */
function heavyPng(side: number): Buffer {
    const chunk = (type: string, data: Buffer): Buffer => {
        const body = Buffer.concat([Buffer.from(type), data]);
        const head = Buffer.alloc(4);
        head.writeUInt32BE(data.length);
        const sum = Buffer.alloc(4);
        sum.writeUInt32BE(crc32(body));
        return Buffer.concat([head, body, sum]);
    };
    const size = Buffer.alloc(13);
    size.writeUInt32BE(side, 0);
    size.writeUInt32BE(side, 4);
    size.set([8, 2, 0, 0, 0], 8);
    const lines = Buffer.concat(Array.from({ length: side }, () => Buffer.concat([Buffer.from([0]), randomBytes(side * 3)])));
    return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", size), chunk("IDAT", deflateSync(lines)), chunk("IEND", Buffer.alloc(0))]);
}

/** What a chat app reads: the tags in the page's own <head>, before any script. */
function tagsOf(html: string): Map<string, string> {
    const head = html.slice(0, html.indexOf("</head>"));
    return new Map([...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)].map(([, name, value]) => [name, value.replaceAll("&amp;", "&")]));
}

test("a product link sent on WhatsApp shows its own card, with a picture light enough to appear", async ({ people }) => {
    const shop = await openShop("متجر الواحة");
    const product = await addProduct(shop, { name: "عطر العود", price: 35_000 });
    const picture = heavyPng(1_000);
    const path = `${shop.id}/heavy.png`;
    const upload = await db.storage.from("product-images").upload(path, picture, { contentType: "image/png" });
    if (upload.error) throw upload.error;
    const { publicUrl } = db.storage.from("product-images").getPublicUrl(path).data;
    await rows(db.from("products").update({ image_url: publicUrl, compare_at_price: 42_000, brand: "باريس كورنر" }).eq("id", product.id).select("id"));
    await changeStore(shop, (saved) => ({ ...saved, brand_kit: { ...(saved.brand_kit as object), identity: { name: shop.name, og_image_url: publicUrl } } }));

    // As a chat app's server reads it. Node finds no *.localhost name, so the shop is named in the Host header.
    const reader = (await people.shopper()).request;
    const read = (address: string) => {
        const { host, pathname } = new URL(address, storeUrl(shop.slug));
        return reader.get(`http://localhost:3001${pathname}`, { headers: { host, "user-agent": "WhatsApp/2.23.20.0 A" } });
    };
    const html = await (await read(`/products/${product.id}`)).text();
    const card = tagsOf(html);
    expect(card.get("og:title")).toBe(`عطر العود — ${shop.name}`);
    expect(card.get("og:site_name")).toBe(shop.name);
    expect(card.get("og:image:type")).toBe("image/jpeg");

    const shown = await read(card.get("og:image") ?? "");
    expect(shown.status()).toBe(200);
    expect(shown.headers()["content-type"]).toBe("image/jpeg");
    expect(shown.headers()["cache-control"]).toContain("s-maxage");
    // A cookie would keep every copy out of the shared cache.
    expect(shown.headers()["set-cookie"]).toBeUndefined();
    expect(picture.length).toBeGreaterThan(2_500_000);
    expect((await shown.body()).length).toBeLessThan(600_000);

    // What Google reads: the shop sells it, the brand made it, and it was dearer.
    const data = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].flatMap(([, json]) => JSON.parse(json));
    expect(data.find((entry) => entry["@type"] === "Product")).toMatchObject({
        brand: { name: "باريس كورنر" },
        offers: { price: 35_000, seller: { name: shop.name }, priceSpecification: { price: 42_000 } },
    });

    // Every other page: its own title, the shop's picture.
    for (const [page, title] of [["/products", "كل المنتجات"], ["/faq", "الأسئلة"], ["/policies/returns", "الإرجاع"]]) {
        const other = tagsOf(await (await read(page)).text());
        expect(other.get("og:title"), page).toContain(title);
        expect(other.get("og:url"), page).toContain(page);
        expect(other.get("og:image"), page).toContain("/share-picture/");
    }
    expect((await read("/share-picture/000000000000")).status()).toBe(404);
});

test("a shop that uploaded no share picture sends one made from its name and first photo, and Google sees the shop, not Fermi", async ({ people }) => {
    const shop = await openShop("متجر الواحة");
    const product = await addProduct(shop, { name: "عطر العود" });
    const other = await addProduct(shop, { name: "عطر الورد" });
    const soldOut = await addProduct(shop, { name: "عطر خلصان" });
    await rows(db.from("products").update({ storefront_sold_out: true }).eq("id", soldOut.id).select("id"));
    // A product page like many shops have: the product and nothing after it.
    await changeStore(shop, (saved) => ({
        ...saved,
        pages: (saved.pages as { page_id: string; sections: { type: string }[] }[]).map((page) =>
            page.page_id === "product" ? { ...page, sections: page.sections.filter((s) => s.type !== "product_grid") } : page,
        ),
    }));
    const path = `${shop.id}/photo.png`;
    const upload = await db.storage.from("product-images").upload(path, heavyPng(300), { contentType: "image/png" });
    if (upload.error) throw upload.error;
    const { publicUrl } = db.storage.from("product-images").getPublicUrl(path).data;
    await rows(db.from("products").update({ image_url: publicUrl }).eq("id", other.id).select("id"));

    const page = await people.shopper();
    const read = (address: string) => {
        const { host, pathname } = new URL(address, storeUrl(shop.slug));
        return page.request.get(`http://localhost:3001${pathname}`, { headers: { host, "user-agent": "WhatsApp/2.23.20.0 A" } });
    };
    const html = await (await read("/")).text();
    expect(html).toMatch(/<title>[^<]*متجر الواحة[^<]*<\/title>/);
    expect(html).toMatch(/<link rel="icon" href="[^"]*favicon\.ico"/); // no logo: never left without an icon
    expect(html.match(/<title>([^<]*)/)?.[1]).not.toContain("Fermi");
    const address = tagsOf(html).get("og:image") ?? "";
    expect(address).toContain("/share-picture/made/");
    const shown = await read(address);
    expect(shown.status()).toBe(200);
    expect(shown.headers()["content-type"]).toBe("image/jpeg");
    expect(shown.headers()["cache-control"]).toContain("s-maxage");
    expect((await shown.body()).length).toBeLessThan(300 * 1024);
    expect((await read("/share-picture/made/000000000000")).status()).toBe(404);

    // The end of a product page leads on to what else can be bought.
    await page.goto(storeUrl(shop.slug, `/products/${product.id}`));
    const more = page.locator("[data-shelf-row]");
    await expect(more.getByText("شوف هم")).toBeVisible();
    await expect(more.getByText(soldOut.name)).toHaveCount(0);
    await more.getByText(other.name).click();
    await expect(page.getByRole("heading", { name: other.name }).first()).toBeVisible();
});
