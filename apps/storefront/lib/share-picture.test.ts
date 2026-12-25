import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import {
  productSharePicture,
  sharePictureVersion,
  storagePictureUrl,
  storeConfigPictures,
  storeSharePicture,
} from "./share-picture";
import { SHARE_PICTURE_MAX_BYTES, lightJpeg, sharePictureResponse } from "./share-picture-render";

const STORAGE = "https://project.supabase.co/storage/v1/object/public";
const UPLOAD = `${STORAGE}/product-images/t1/oud.png`;

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
});

describe("storagePictureUrl", () => {
  it("accepts a public upload of this project", () => {
    expect(storagePictureUrl(UPLOAD)).toBe(UPLOAD);
  });

  it.each([
    "https://elsewhere.example/storage/v1/object/public/a.png",
    "https://project.supabase.co/rest/v1/orders",
    `${STORAGE}/../../../../rest/v1/orders`,
    `${STORAGE}/%2e%2e/%2e%2e/%2e%2e/%2e%2e/auth/v1/admin`,
    "https://user:pass@project.supabase.co/storage/v1/object/public/a.png",
    "/templates/hero.png",
    "",
    null,
  ])("refuses %s", (url) => {
    expect(storagePictureUrl(url)).toBeNull();
  });
});

describe("share picture addresses", () => {
  it("points a product at the store's own address, by id and picture", () => {
    expect(productSharePicture("https://oasis.example", { id: "p1", image_url: UPLOAD })).toEqual({
      url: `https://oasis.example/share-picture/product/p1/${sharePictureVersion(UPLOAD)}`,
      type: "image/jpeg",
    });
  });

  it("changes the address when the picture changes", () => {
    expect(sharePictureVersion(UPLOAD)).not.toBe(sharePictureVersion(`${UPLOAD}?v=2`));
  });

  it("passes on a picture that is not our upload, and none when there is none", () => {
    const outside = "https://images.example/a.jpg";
    expect(storeSharePicture("https://oasis.example", outside)).toEqual({ url: outside });
    expect(storeSharePicture("https://oasis.example", " ")).toBeUndefined();
    expect(productSharePicture("https://oasis.example", { id: "p1", image_url: null })).toBeUndefined();
  });

  it("lists every picture a store's pages can point at", () => {
    const pictures = storeConfigPictures({
      store_config: { seo: { og_image_url: "a" } },
      store_config_v2: {
        brand_kit: { identity: { og_image_url: "b" } },
        pages: [{ page_id: "home", sections: [], meta: { og_image_url: "c" } }, { page_id: "faq", sections: [] }],
        custom_pages: [{ id: "1", slug: "x", sections: [], meta: { og_image_url: "a" } }],
      },
    });
    expect(pictures).toEqual(["a", "b", "c"]);
    expect(storeConfigPictures({ store_config_v2: { pages: "broken" } })).toEqual([]);
  });
});

/** A noisy picture: the hardest kind to make light. */
async function noise(side: number): Promise<Uint8Array> {
  return sharp({
    create: {
      width: side,
      height: side,
      channels: 3,
      background: "#808080",
      noise: { type: "gaussian", mean: 128, sigma: 25 },
    },
  })
    .png()
    .toBuffer();
}

describe("lightJpeg", () => {
  it("makes a heavy PNG a JPEG inside the limit", async () => {
    const heavy = await noise(1600);
    expect(heavy.length).toBeGreaterThan(2_000_000);
    const out = await lightJpeg(heavy);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width, meta.height)).toBeLessThanOrEqual(1200);
    expect(out.length).toBeLessThanOrEqual(SHARE_PICTURE_MAX_BYTES);
  });

  it("puts a see-through logo on white and never enlarges it", async () => {
    const clear = await sharp({
      create: { width: 320, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const { data, info } = await sharp(await lightJpeg(clear)).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([320, 200]);
    expect(data[0]).toBeGreaterThan(250);
  });
});

describe("sharePictureResponse", () => {
  const answer = (body: BodyInit, type: string, status = 200) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status, headers: { "content-type": type } })));

  it("answers a light JPEG that can be kept for good", async () => {
    answer(Buffer.from(await noise(200)), "image/png");
    const res = await sharePictureResponse(UPLOAD, { draftView: false });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("s-maxage=2592000");
  });

  it("never shares the draft view's picture", async () => {
    answer(Buffer.from(await noise(200)), "image/png");
    const res = await sharePictureResponse(UPLOAD, { draftView: true });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it.each([
    ["storage is down", "", "text/plain", 503],
    ["the file is an SVG", "<svg/>", "image/svg+xml", 200],
    ["the file is damaged", "not a picture", "image/png", 200],
  ])("sends the reader to the upload, uncached, when %s", async (_why, body, type, status) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    answer(body, type, status);
    const res = await sharePictureResponse(UPLOAD, { draftView: false });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(UPLOAD);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("fetches nothing outside our storage", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    expect((await sharePictureResponse("https://elsewhere.example/a.png", { draftView: false })).status).toBe(404);
    expect(fetched).not.toHaveBeenCalled();
  });
});
