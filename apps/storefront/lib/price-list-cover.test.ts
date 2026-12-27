import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRICE_LIST_LOOKS, type PriceListEntry } from "@scheniders/shared";
import { coverPhotos } from "@scheniders/sections/price-list/cover";
import type { Tenant } from "./types";

vi.mock("./queries", () => ({ listProducts: vi.fn() }));

import { priceListCover, priceListCoverVersion, priceListSharePicture } from "./price-list-cover";
import { drawPriceListCover } from "./price-list-cover-render";

const STORAGE = "https://project.supabase.co/storage/v1/object/public/product-images";
const shop = (over: Partial<Tenant> = {}): Tenant =>
  ({ id: "t1", business_name: "عطور الرافدين", store_config: {}, store_config_v2: null, ...over }) as Tenant;
const entry = (id: string, over: Partial<PriceListEntry> = {}): PriceListEntry => ({
  id, name: id, detail: "", price: 23750, from: false, was: null, image: `${STORAGE}/${id}.jpg`, category: null, soldOut: false, minPieces: null, sell_unit: null, unit_step: null, ...over,
});
const list = (entries: PriceListEntry[]) => ({ look: "shanasheel", kind: "retail", entries }) as const;
const painted = (primary: string) => shop({ store_config_v2: { brand_kit: { colors: { primary } } } as Tenant["store_config_v2"] });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.spyOn(process, "cwd").mockReturnValue(path.resolve(__dirname, ".."));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("priceListCover", () => {
  it("shows the first three products that can be bought and have a photo of ours", () => {
    const entries = [entry("a", { soldOut: true }), entry("b"), entry("c", { image: null }), entry("d", { image: "https://elsewhere.test/d.jpg" }), entry("e"), entry("f"), entry("g")];
    expect(priceListCover(shop(), list(entries)).photos).toEqual(["b", "e", "f"].map((id) => `${STORAGE}/${id}.jpg`));
  });

  it("shows no photo on the lit board, which has only words", () => {
    expect(priceListCover(shop(), { ...list([entry("a")]), look: "led" }).photos).toEqual([]);
  });

  it("says which list it is", () => {
    expect(priceListCover(shop(), list([])).line).toBe("قائمة الأسعار");
    expect(priceListCover(shop(), { ...list([]), kind: "wholesale" }).line).toBe("أسعار الجملة");
  });

  it("gets a new address with a new look or photo, and keeps it when a price changes", () => {
    const version = (over: Partial<Parameters<typeof priceListCover>[1]>) => priceListCoverVersion(priceListCover(shop(), { ...list([entry("a")]), ...over }));
    expect(version({ look: "menu" })).not.toBe(version({}));
    expect(version({ entries: [entry("b")] })).not.toBe(version({}));
    expect(version({ entries: [entry("a", { price: 19000 })] })).toBe(version({}));
  });

  it("gets a new address when the store's colour changes", () => {
    const version = (tenant: Tenant) => priceListCoverVersion(priceListCover(tenant, list([])));
    expect(version(painted("#1c7a6c"))).not.toBe(version(painted("#d6172f")));
    expect(version(painted("#1c7a6c"))).toBe(version(painted("#1c7a6c")));
  });

  it("has no address on a request without a host", () => {
    const cover = priceListCover(shop(), list([]));
    expect(priceListSharePicture("", "a1b2c3d4e5f6", cover)).toBeUndefined();
    expect(priceListSharePicture("https://a.usefermi.com", "a1b2c3d4e5f6", cover)?.url).toMatch(/^https:\/\/a\.usefermi\.com\/share-picture\/list\/a1b2c3d4e5f6\/[0-9a-f]{12}$/);
  });
});

describe("drawPriceListCover", () => {
  // A photo in a colour no look uses, so what is on the card can be counted.
  const photo = () => sharp({ create: { width: 300, height: 400, channels: 3, background: "#ff00ff" } }).png().toBuffer();
  /** The part of a card in one colour, as near to it as a JPEG keeps it. */
  const partIn = async (jpeg: Buffer, colour: readonly [number, number, number]) => {
    const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
    let found = 0;
    for (let i = 0; i < data.length; i += info.channels) if (colour.every((channel, at) => Math.abs(data[i + at] - channel) < 40)) found += 1;
    return found / (info.width * info.height);
  };
  const photoPart = (jpeg: Buffer) => partIn(jpeg, [255, 0, 255]);

  it.each(PRICE_LIST_LOOKS)("draws %s light, whole, and with room for its words however many photos there are", async (look) => {
    const file = await photo();
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(file), { headers: { "content-type": "image/png" } }));
    for (let count = 0; count <= coverPhotos(look); count++) {
      const photos = Array.from({ length: count }, (_, i) => `${STORAGE}/${i}.png`);
      const { jpeg, whole } = await drawPriceListCover({ look, name: "عطور الرافدين & Co", line: "قائمة الأسعار", photos, colour: null });
      expect(whole).toBe(true);
      expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
      expect(jpeg.length).toBeLessThan(300 * 1024);
      const part = await photoPart(jpeg);
      if (count === 0) expect(part).toBe(0);
      else expect(part).toBeGreaterThan(0.08);
      expect(part).toBeLessThan(0.55);
    }
  });

  it("paints «لون متجرك» in the store's own colour", async () => {
    const draw = (tenant: Tenant) => drawPriceListCover(priceListCover(tenant, { ...list([]), look: "brand" }));
    const teal = [0x1c, 0x7a, 0x6c] as const;
    expect(await partIn((await draw(painted("#1c7a6c"))).jpeg, teal)).toBeGreaterThan(0.3);
    expect(await partIn((await draw(shop())).jpeg, teal)).toBe(0);
  });

  it("leaves out a photo that can't be read, and says so", async () => {
    const file = await photo();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", async (url: string) =>
      url.endsWith("gone.png") ? new Response(null, { status: 404 }) : new Response(new Uint8Array(file), { headers: { "content-type": "image/png" } }));
    const { jpeg, whole } = await drawPriceListCover({ look: "menu", name: "شنايدر", line: "قائمة الأسعار", photos: [`${STORAGE}/gone.png`, `${STORAGE}/a.png`], colour: null });
    expect(whole).toBe(false);
    expect(await photoPart(jpeg)).toBeGreaterThan(0.1);
  });

  it("draws a shop whose name is emoji alone", async () => {
    const name = priceListCover(shop({ business_name: "🌹🌹" }), list([])).name;
    expect(name).toBe("");
    const { jpeg } = await drawPriceListCover({ look: "poster", name, line: "قائمة الأسعار", photos: [], colour: null });
    expect(await sharp(jpeg).metadata()).toMatchObject({ width: 1200, height: 630 });
  });
});
