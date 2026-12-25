import type { Page } from "@playwright/test";
import { anonymous, clientFor, db, rows, storeUrl } from "../src/backend";
import { testFile, haveClip, havePhoto } from "../src/clips";
import { addProduct, openPaidShop, openShop, type Product, type Shop } from "../src/shop";
import { expect, test } from "../src/test";

async function shopWithClips(): Promise<{ shop: Shop; products: Product[] }> {
    const shop = await openShop("عطور دجلة");
    const products = [
        await addProduct(shop, { name: "عطر الورد", price: 20_000 }),
        await addProduct(shop, { name: "عطر العود", price: 35_000 }),
        await addProduct(shop, { name: "عطر بلا مقطع", price: 15_000 }),
    ];
    for (const product of products) await havePhoto(shop, product);
    for (const product of products.slice(0, 2)) await haveClip(shop, product);
    return { shop, products };
}

const isClip = (url: string) => url.includes("/product-clips/");

/** Every clip file the page asked for. */
function clipsAsked(page: Page): string[] {
    const asked: string[] = [];
    page.on("request", (request) => void (isClip(request.url()) && asked.push(request.url())));
    return asked;
}

/** The names of the products whose clip plays, in the order they started, and the most that ever played together. */
async function watchPlays(page: Page): Promise<() => Promise<{ started: string[]; most: number }>> {
    await page.addInitScript(() => {
        const log = { started: [] as string[], most: 0 };
        Object.assign(window, { clipLog: log });
        document.addEventListener("bk-clip", (event) => {
            if (!(event instanceof CustomEvent) || event.detail !== true || !(event.target instanceof HTMLElement)) return;
            log.started.push(event.target.dataset.clip ?? "");
            const playing = [...document.querySelectorAll("video")].filter((v) => !v.paused).length;
            log.most = Math.max(log.most, playing, document.querySelectorAll("[data-playing]").length);
        });
    });
    return () => page.evaluate(() => (window as unknown as { clipLog: { started: string[]; most: number } }).clipLog);
}

/**
 * A phone on a good line. The player reads the line from the page's own downloads and starts nothing below
 * 1.6 Mbit/s, and a test machine busy with four browsers downloads slower than that.
 */
async function onAGoodLine(page: Page): Promise<void> {
    await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "connection", { value: { saveData: false, effectiveType: "4g", downlink: 10 }, configurable: true });
        const entries = performance.getEntriesByType.bind(performance);
        performance.getEntriesByType = (type) => (type === "resource" ? [] : entries(type));
    });
}

/** Brings the first card with a clip to the middle of the screen. */
async function lookAtCards(page: Page): Promise<void> {
    const marks = page.locator("[data-clip]");
    // The cards arrive hidden and are shown a moment later; the page cannot scroll to a hidden one.
    await expect(marks.first()).toBeVisible();
    await marks.first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
}

test("clips play inside the cards, one at a time, and only after the page is there", async ({ people }) => {
    const { shop } = await shopWithClips();
    const page = await people.shopper();
    const asked = clipsAsked(page);
    const plays = await watchPlays(page);
    await onAGoodLine(page);
    let askedBeforeLoad = -1;
    page.once("load", () => (askedBeforeLoad = asked.length));
    await page.goto(storeUrl(shop.slug, "/products"));
    expect(askedBeforeLoad).toBe(0);
    await lookAtCards(page);
    await expect.poll(async () => new Set((await plays()).started).size, { timeout: 30_000 }).toBe(2);
    expect((await plays()).most).toBe(1);
    // The product without a clip has no mark on it.
    expect(await page.locator("[data-clip]").count()).toBe(2);
    // They rest after two plays each: a page left open does not play for ever.
    await expect.poll(async () => (await plays()).started.length, { timeout: 30_000 }).toBe(4);
    await page.waitForTimeout(4_000);
    expect((await plays()).started).toHaveLength(4);
    // A tap on a card with a clip still opens the product.
    await page.getByText("عطر الورد").first().click();
    await expect(page).toHaveURL(/\/products\/.+/);
});

// These templates draw their own card, where the name's link does not always reach the photo.
test("a tap on the photo opens the product in the templates with their own cards", async ({ people }) => {
    const page = await people.shopper();
    for (const look of ["t1_track", "t2_volt", "t2_nightdesk", "t2_enamel", "t2_livery", "t2_workshop"]) {
        const { shop } = await shopWithClips();
        const [{ store_config_v2: config }] = await rows(db.from("tenants").select("store_config_v2").eq("id", shop.id));
        for (const { sections } of config.pages) for (const section of sections) if (section.type === "product_grid") section.base.look_id = look;
        await rows(db.from("tenants").update({ store_config_v2: config }).eq("id", shop.id).select("id"));
        await page.goto(storeUrl(shop.slug, "/products"));
        // One with a clip on its photo, and one without.
        for (const name of ["عطر الورد", "عطر بلا مقطع"]) {
            const photo = page.locator("article").filter({ hasText: name }).locator("img").first();
            const opens = () => photo.evaluate((img) => {
                // To the middle of the screen, clear of the store's floating top bar. On every try: a card still hidden cannot be scrolled to.
                img.scrollIntoView({ block: "center", behavior: "instant" });
                const box = img.getBoundingClientRect();
                const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
                return hit?.closest("a")?.getAttribute("href") ?? `nothing: the tap lands on <${hit?.tagName.toLowerCase() ?? "no element"}>`;
            });
            await expect.poll(opens, { message: `${look}, ${name}` }).toMatch(/\/products\/.+/);
        }
    }
});

for (const [name, hints] of [
    ["data saver", { saveData: true, effectiveType: "4g", downlink: 9 }],
    ["a 3G line", { saveData: false, effectiveType: "3g", downlink: 1 }],
] as const) {
    test(`with ${name} the photos stay and no clip is downloaded`, async ({ people }) => {
        const { shop } = await shopWithClips();
        const page = await people.shopper();
        const asked = clipsAsked(page);
        await page.addInitScript((value) => Object.defineProperty(Navigator.prototype, "connection", { value, configurable: true }), hints);
        await page.goto(storeUrl(shop.slug, "/products"));
        await lookAtCards(page);
        await page.waitForTimeout(6_000);
        expect(asked).toEqual([]);
        await expect(page.locator("[data-playing]")).toHaveCount(0);
    });
}

test("a clip that will not come leaves the photo, and no other clip is tried", async ({ people }) => {
    const { shop } = await shopWithClips();
    const page = await people.shopper();
    const asked = clipsAsked(page);
    await page.route(
        (url) => isClip(url.pathname),
        () => new Promise<void>(() => {}),
    );
    await onAGoodLine(page);
    await page.goto(storeUrl(shop.slug, "/products"));
    await lookAtCards(page);
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    // Longer than the wait for a start (6 s), a rest, and a next try.
    await page.waitForTimeout(11_000);
    expect(new Set(asked).size).toBe(1);
    await expect(page.locator("[data-playing]")).toHaveCount(0);
});

test("on the product page a tap gives the clip its sound, also for someone who asked for less motion", async ({ people }) => {
    const { shop, products } = await shopWithClips();
    const page = await people.shopper();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const asked = clipsAsked(page);
    await page.goto(storeUrl(shop.slug, `/products/${products[0].id}`));
    const start = page.getByRole("button", { name: "شغّل المقطع" }).first();
    await expect(start).toBeVisible();
    await page.waitForTimeout(4_000);
    expect(asked).toEqual([]);
    await start.click();
    await expect(page.locator("[data-clip-main][data-playing]")).toHaveCount(1);
    const muted = () => page.locator("video").evaluate((v: HTMLVideoElement) => v.muted);
    expect(await muted()).toBe(true);
    await page.getByRole("button", { name: "شغّل الصوت" }).click();
    expect(await muted()).toBe(false);
});

test("a shop with no clips gets no trace of them", async ({ people }) => {
    const shop = await openShop();
    await addProduct(shop);
    const page = await people.shopper();
    await page.goto(storeUrl(shop.slug, "/products"));
    await expect(page.getByText("عطر الاختبار").first()).toBeVisible();
    expect(await page.content()).not.toMatch(/data-clip|bk-clip/);
});

test("the merchant picks 8 seconds of a long video, saves, and the store has the clip", async ({ people }) => {
    const shop = await openPaidShop();
    const product = await addProduct(shop);
    await havePhoto(shop, product);
    const page = await people.merchant(shop.owner);
    await page.goto(`/products/${product.id}/edit`);
    const field = page.locator("[data-clip-field]");
    await field.locator("input[type=file]").setInputFiles(testFile("long-video.mp4"));
    await expect(field.getByText("يا 8 ثواني تريد؟")).toBeVisible();
    await field.getByRole("slider").fill("3");
    await field.getByRole("button", { name: "استعمل هاي الثواني" }).click();
    await expect(field.getByText("الفيديو القصير · 8 ثواني")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "احفظ", exact: true }).click();

    const saved = async () => (await rows(db.from("products").select("clip").eq("id", product.id).single())).clip as { path: string; seconds: number } | null;
    await expect.poll(saved).toMatchObject({ seconds: 8 });
    const clip = await saved();
    expect(clip?.path.startsWith(`${shop.id}/`)).toBe(true);
    const { data: file, error } = await anonymous().storage.from("product-clips").download(clip?.path ?? "");
    expect(error).toBeNull();
    // 1280x720 came in; what goes out is small enough for a phone.
    expect(file?.size).toBeLessThan(1_500_000);

    const shopper = await people.shopper();
    await shopper.goto(storeUrl(shop.slug, `/products/${product.id}`));
    await expect(shopper.locator("[data-clip-main]").first()).toBeAttached();

    await page.reload();
    await field.getByRole("button", { name: "شيله" }).click();
    // Pressed before the product's price tiers and options arrived, «احفظ» keeps the edit and says to try again.
    await expect(async () => {
        const save = page.getByRole("button", { name: "احفظ", exact: true });
        if (await save.isVisible()) await save.click({ timeout: 1_000 });
        await expect.poll(saved, { timeout: 3_000 }).toBeNull();
    }).toPass({ timeout: 20_000 });
});

test("a shop cannot show or write another shop's clip", async () => {
    const [mine, other] = [await openShop(), await openShop()];
    const product = await addProduct(mine);
    const theirs = await haveClip(other, await addProduct(other));
    const owner = clientFor(mine.owner.accessToken);
    const stolen = await owner.from("products").update({ clip: { path: theirs, seconds: 2, sound: false } }).eq("id", product.id);
    expect(stolen.error?.code).toBe("23514");
    const written = await owner.storage.from("product-clips").upload(`${other.id}/${crypto.randomUUID()}.mp4`, new Blob(["x"], { type: "video/mp4" }));
    expect(written.error).not.toBeNull();
    const removed = await owner.storage.from("product-clips").remove([theirs]);
    expect(removed.data ?? []).toEqual([]);
    const stranger = await anonymous().storage.from("product-clips").upload(`${mine.id}/${crypto.randomUUID()}.mp4`, new Blob(["x"], { type: "video/mp4" }));
    expect(stranger.error).not.toBeNull();
});
