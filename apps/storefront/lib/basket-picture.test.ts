import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PICTURE_HEIGHT, PICTURE_WIDTH, photoTiles, pictureOverlay } from "./basket-picture";
import { drawBasketPicture, type BasketPicture } from "./basket-picture-render";

const STORAGE = "https://project.supabase.co/storage/v1/object/public/product-images";
const colours = { surface: "#ffffff", ink: "#111111", primary: "#ff00ff", onPrimary: "#000000" };

const solid = (background: string) => sharp({ create: { width: 400, height: 400, channels: 3, background } }).png().toBuffer();

let photos: Record<string, Buffer>;
beforeEach(async () => {
  photos = { [`${STORAGE}/red.png`]: await solid("#ff0000"), [`${STORAGE}/green.png`]: await solid("#00ff00"), [`${STORAGE}/logo.png`]: await solid("#0000ff") };
  vi.spyOn(process, "cwd").mockReturnValue(path.resolve(__dirname, ".."));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async (url: string) =>
    photos[url] ? new Response(new Uint8Array(photos[url]), { headers: { "content-type": "image/png" } }) : new Response(null, { status: 404 }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const basket = (over: Partial<BasketPicture>): BasketPicture => ({
  photos: [`${STORAGE}/red.png`, `${STORAGE}/green.png`],
  products: 2,
  badge: { total: 66_500 },
  locale: "ar",
  colours,
  store: { name: "شنايدر", logo: null },
  ...over,
});

/** The colour at one point of the drawn picture. */
async function colourAt(jpeg: Buffer, left: number, top: number) {
  const [r, g, b] = await sharp(jpeg).extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
  const on = (v: number) => (v > 170 ? "f" : v < 85 ? "0" : "8");
  return on(r) + on(g) + on(b);
}

describe("photoTiles", () => {
  it("starts on the right and reaches both edges", () => {
    for (const count of [1, 2, 3, 4]) {
      const tiles = photoTiles(count);
      expect(tiles[0].left + tiles[0].width).toBe(PICTURE_WIDTH);
      expect(tiles.at(-1)?.left).toBe(0);
      for (const [i, tile] of tiles.slice(1).entries()) expect(tiles[i].left - (tile.left + tile.width)).toBe(8);
    }
  });
});

describe("pictureOverlay", () => {
  const over = (products: number, badge: BasketPicture["badge"] = null) =>
    pictureOverlay({ tiles: photoTiles(Math.min(products, 4)), products, badge, locale: "ar", colours });
  it("counts the products it has no room for, the covered one with them", () => {
    expect(over(4)).not.toContain("fill-opacity");
    expect(over(7)).toContain("fill-opacity");
    // «+» and «4»
    expect(over(7).match(/<path/g)).toHaveLength(2);
  });
  it("writes the whole total, or a plus, or nothing", () => {
    // 66,500 and د.ع
    expect(over(2, { total: 66_500 }).match(/<path/g)).toHaveLength(6 + 3);
    expect(over(2, "plus").match(/<path/g)).toHaveLength(1);
    expect(over(2)).not.toContain("<path");
  });
});

describe("drawBasketPicture", () => {
  it("shows the first product on the right and the total inside the middle square", async () => {
    const { jpeg, whole } = await drawBasketPicture(basket({}));
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: PICTURE_WIDTH, height: PICTURE_HEIGHT });
    expect(jpeg.length).toBeLessThan(300 * 1024);
    expect(whole).toBe(true);
    expect(await colourAt(jpeg, 1100, 100)).toBe("f00");
    expect(await colourAt(jpeg, 100, 100)).toBe("0f0");
    expect(await colourAt(jpeg, 600, 480)).toBe("f0f");
  });
  it("stands a single photo beside the shop's own logo", async () => {
    const { jpeg } = await drawBasketPicture(basket({ photos: [`${STORAGE}/red.png`], products: 1, store: { name: "شنايدر", logo: `${STORAGE}/logo.png` } }));
    expect(await colourAt(jpeg, 700, 100)).toBe("f00");
    expect(await colourAt(jpeg, 281, 265)).toBe("00f");
    expect(await colourAt(jpeg, 40, 40)).toBe("fff");
  });
  it("draws without a photo it cannot read, and says so, so that nobody keeps it", async () => {
    const { jpeg, whole } = await drawBasketPicture(basket({ photos: [`${STORAGE}/red.png`, `${STORAGE}/lost.png`] }));
    expect(whole).toBe(false);
    expect(await colourAt(jpeg, 1100, 100)).toBe("f00");
    const none = await drawBasketPicture(basket({ photos: [], products: 0 }));
    expect(none.whole).toBe(true);
    expect((await sharp(none.jpeg).metadata()).width).toBe(PICTURE_WIDTH);
  });
});
