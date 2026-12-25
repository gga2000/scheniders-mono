import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { LOUDEST } from "./booth";
import { bandAt, bandsOf } from "./loudness";
import soundUp from "./sound_up";

const shop = (...names: string[]) =>
  ({
    products: names.map((name) => ({ id: name, slug: name, name, price: 50_000, image_url: `/${name}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product),
    runtime: { locale: "ar" },
  }) as unknown as SectionRenderContext;
const BANDS = soundUp.defaultProps.bands;
const read = (ctx: SectionRenderContext, bands = BANDS) => bandsOf(bands, ctx).map((b) => b.product?.name ?? null);

describe("how loud people want it", () => {
  it("silence has a word of its own, and the loudest step has the last one", () => {
    const words = Array.from({ length: LOUDEST + 1 }, (_, level) => bandAt(level, BANDS.length));
    expect(words[0]).toBe(0);
    expect(words[1]).toBe(1);
    expect(words[LOUDEST]).toBe(BANDS.length - 1);
    words.slice(1).forEach((band, i) => expect(band - words[i]).toBeGreaterThanOrEqual(0));
    expect(new Set(words).size).toBe(BANDS.length);
  });

  it("each word brings the thing that is that loud", () => {
    expect(read(shop("سماعة راس عازلة", "سماعات أذن", "سبيكر صغير", "سبيكر حفلات", "سب ووفر"))).toEqual(["سماعة راس عازلة", "سماعات أذن", "سبيكر صغير", "سبيكر حفلات", "سب ووفر"]);
  });

  it("says nothing where the shop has nothing that loud", () => {
    expect(read(shop("سبيكر حفلات"))[2]).toBeNull();
    expect(read(shop("كيبل", "شاحن"))).toEqual(BANDS.map(() => null));
  });

  it("the shop's own pick wins", () => {
    const own = BANDS.map((b, i) => (i === 2 ? { ...b, product_ids: ["كيبل"] } : b));
    expect(read(shop("سبيكر صغير", "كيبل"), own)[2]).toBe("كيبل");
  });
});
