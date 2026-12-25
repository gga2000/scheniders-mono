import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRICE_LIST_LOOKS, type PriceListEntry } from "@scheniders/shared";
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

  it("has no address on a request without a host", () => {
    const cover = priceListCover(shop(), list([]));
    expect(priceListSharePicture("", "a1b2c3d4e5f6", cover)).toBeUndefined();
    expect(priceListSharePicture("https://a.usefermi.com", "a1b2c3d4e5f6", cover)?.url).toMatch(/^https:\/\/a\.usefermi\.com\/share-picture\/list\/a1b2c3d4e5f6\/[0-9a-f]{12}$/);
  });
});

describe("drawPriceListCover", () => {
  const green = () => sharp({ create: { width: 300, height: 400, channels: 3, background: "#00ff00" } }).png().toBuffer();
  const greenPart = async (jpeg: Buffer) => {
    const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
    let found = 0;
    for (let i = 0; i < data.length; i += info.channels) if (data[i + 1] > 200 && data[i] < 90 && data[i + 2] < 90) found += 1;
    return found / (info.width * info.height);
  };

  it.each(PRICE_LIST_LOOKS)("draws %s light, whole, and with room for its words however many photos there are", async (look) => {
    const photo = await green();
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(photo), { headers: { "content-type": "image/png" } }));
    for (const count of [0, 1, 2, 3]) {
      const photos = Array.from({ length: count }, (_, i) => `${STORAGE}/${i}.png`);
      const { jpeg, whole } = await drawPriceListCover({ look, name: "عطور الرافدين & Co", line: "قائمة الأسعار", photos });
      expect(whole).toBe(true);
      expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
      expect(jpeg.length).toBeLessThan(300 * 1024);
      const part = await greenPart(jpeg);
      if (count === 0) expect(part).toBe(0);
      else expect(part).toBeGreaterThan(0.1);
      expect(part).toBeLessThan(0.55);
    }
  });

  it("leaves out a photo that can't be read, and says so", async () => {
    const photo = await green();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", async (url: string) =>
      url.endsWith("gone.png") ? new Response(null, { status: 404 }) : new Response(new Uint8Array(photo), { headers: { "content-type": "image/png" } }));
    const { jpeg, whole } = await drawPriceListCover({ look: "menu", name: "شنايدر", line: "قائمة الأسعار", photos: [`${STORAGE}/gone.png`, `${STORAGE}/a.png`] });
    expect(whole).toBe(false);
    expect(await greenPart(jpeg)).toBeGreaterThan(0.1);
  });

  it("draws a shop whose name is emoji alone", async () => {
    const name = priceListCover(shop({ business_name: "🌹🌹" }), list([])).name;
    expect(name).toBe("");
    const { jpeg } = await drawPriceListCover({ look: "poster", name, line: "قائمة الأسعار", photos: [] });
    expect(await sharp(jpeg).metadata()).toMatchObject({ width: 1200, height: 630 });
  });
});
