import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product, Tenant } from "./types";

const listProducts = vi.fn<() => Promise<Partial<Product>[]>>();
vi.mock("@/lib/queries", () => ({ listProducts: () => listProducts() }));
vi.mock("./queries", () => ({ listProducts: () => listProducts() }));

import { madePicture, madePictureVersion, storeCardPicture } from "./made-share-picture";
import { drawMadePicture } from "./made-share-picture-render";

const STORAGE = "https://project.supabase.co/storage/v1/object/public/product-images";
const shop = (over: Partial<Tenant> = {}): Tenant =>
  ({ id: "t1", business_name: "متجر الواحة", store_config: {}, store_config_v2: null, ...over }) as Tenant;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.spyOn(process, "cwd").mockReturnValue(path.resolve(__dirname, ".."));
  listProducts.mockResolvedValue([]);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("storeCardPicture", () => {
  it("makes a picture only for a store that uploaded none", async () => {
    const own = shop({ store_config: { seo: { og_image_url: `${STORAGE}/own.jpg` } } } as Partial<Tenant>);
    expect((await storeCardPicture(own, "https://a.usefermi.com"))?.url).not.toContain("/made/");
    expect(listProducts).not.toHaveBeenCalled();
    expect((await storeCardPicture(shop(), "https://a.usefermi.com"))?.url).toMatch(
      /^https:\/\/a\.usefermi\.com\/share-picture\/made\/[0-9a-f]{12}$/,
    );
  });
});

describe("madePicture", () => {
  it("takes the first product photo kept in our storage", async () => {
    listProducts.mockResolvedValue([{ image_url: null }, { image_url: "https://elsewhere.test/a.jpg" }, { image_url: `${STORAGE}/b.jpg` }]);
    expect((await madePicture(shop())).photo).toBe(`${STORAGE}/b.jpg`);
  });
  it("drops emoji the font cannot draw and shortens an endless name", async () => {
    expect((await madePicture(shop({ business_name: "وردة 🌹 شوب" }))).name).toBe("وردة شوب");
    expect((await madePicture(shop({ business_name: "س".repeat(90) }))).name).toHaveLength(61);
  });
  it("gets a new address when anything on it changes", async () => {
    const made = await madePicture(shop());
    expect(madePictureVersion({ ...made, ground: "#5a2333" })).not.toBe(madePictureVersion(made));
  });
});

describe("drawMadePicture", () => {
  const made = { name: "متجر <الواحة> & Co", ground: "#5a2333", ink: "#ffffff", photo: null };
  it("draws a light 1200 x 630 card with the name on the store's colour", async () => {
    const jpeg = await drawMadePicture(made);
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
    expect(jpeg.length).toBeLessThan(300 * 1024);
    const [red] = (await sharp(jpeg).stats()).channels;
    expect(red.max).toBeGreaterThan(240); // white letters
  });
  it("puts the photo on the right and fits a very long name", async () => {
    const photo = await sharp({ create: { width: 300, height: 900, channels: 3, background: "#00ff00" } }).png().toBuffer();
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(photo), { headers: { "content-type": "image/png" } }));
    const jpeg = await drawMadePicture({ ...made, name: "س".repeat(60), photo: `${STORAGE}/b.png` });
    const right = await sharp(
      await sharp(jpeg).extract({ left: 700, top: 0, width: 400, height: 630 }).png().toBuffer(),
    ).stats();
    expect(right.channels[1].mean).toBeGreaterThan(240);
    expect(right.channels[0].mean).toBeLessThan(15);
  });
});
