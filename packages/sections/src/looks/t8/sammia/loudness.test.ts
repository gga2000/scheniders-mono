import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { bandAt, LOUDEST } from "./booth";
import { bandsOf } from "./loudness";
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

  // What stands under each word when it is all the shop has.
  it.each([
    ["سماعة راس بلوتوث عازلة للضوضاء Sony WH-1000XM5", "quiet alone"],
    ["سماعات Anker Soundcore Q30 ANC", "quiet alone"],
    ["JBL Tune 230NC TWS", "quiet alone"],
    ["سماعة راس بعزل صوت", "quiet alone"],
    ["سماعة JBL Tune 520BT", "alone"],
    ["سماعة أذن سلك 3.5mm", "alone"],
    ["TWS Earbuds with Charging Case", "alone"],
    ["سماعة بلاي ستيشن 5 Pulse 3D", "quiet alone"],
    ["سماعة بلوتوث سباحة عازلة للماء", "alone"],
    ["سبيكر JBL Go 4 عازل للماء", "room"],
    ["Speaker with SD card slot", "room"],
    ["سماعات كمبيوتر 2.0 USB", "room"],
    ["سبيكر حفلات JBL PartyBox 110", "crowd"],
    ["سماعة حفلات 1000 واط بعجلات", "crowd"],
    ["سپیکەری گەورە بۆ ئاهەنگ", "crowd"],
    ["سماعات سيارة 6.5 انج Kenwood", "street"],
    ["صب ووفر سيارة 12 انج Pioneer", "street"],
    ["ساوندبار 2.1 مع صب ووفر لاسلكي", "room street"],
    // Not one of them: what goes with it, and what only sounds like it.
    ["كفر ايربودز برو سيليكون", ""],
    ["AirPods Pro 2 silicone case", ""],
    ["Headphone stand aluminium", ""],
    ["كيبل سماعة AUX متر", ""],
    ["SanDisk SD Card 64GB", ""],
    ["حامل موبايل للسيارة مغناطيسي", ""],
    ["شريط عازل كهربائي اسود", ""],
    ["مكبر شاشة الموبايل", ""],
    ["Low noise PC fan 120mm", ""],
    ["سماعة باب انتركم فيديو", ""],
    ["شاشة مكتبية مع سماعات", ""],
  ])("%s: %s", (name, words) => {
    const under = read(shop(name)).flatMap((found, i) => (found ? BANDS[i].kind : []));
    expect(under.join(" ")).toBe(words);
  });

  it("headphones that shut noise out come before others that only might", () => {
    expect(read(shop("سماعة راس سلك", "سماعة راس ANC"))[0]).toBe("سماعة راس ANC");
  });

  it("the shop's own pick wins", () => {
    const own = BANDS.map((b, i) => (i === 2 ? { ...b, product_ids: ["كيبل"] } : b));
    expect(read(shop("سبيكر صغير", "كيبل"), own)[2]).toBe("كيبل");
  });
});
