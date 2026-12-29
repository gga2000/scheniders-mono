// @vitest-environment jsdom
// =====================================================================
// What a finger does in the openings of the tech looks
// =====================================================================
// Each opening does what its product does in life: a flash lights a dark
// room, a strip colours a desk, a fridge opens, a car answers with its lights,
// a tool comes off the wall. A shopper who asked for less movement gets the
// same without the way there, and a merchant can turn the scene off.
// =====================================================================

import { existsSync } from "node:fs";
import path from "node:path";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import type { CartItem } from "@scheniders/shared";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import { useCart } from "../../helpers/cart-store";
import { StoreBaseProvider } from "../../helpers/store-context";
import type { Product } from "../../types";
import { LIVERY_ID, NIGHTDESK_ID, VOLT_ID, WORKSHOP_ID } from "./ids";
import enamel_hero from "./enamel/enamel_hero";
import car_picker from "./livery/car_picker";
import { sayCar } from "./livery/use-car";
import { lightAt, wordsAt } from "./nightdesk/light";
import scene_hero from "./nightdesk/scene_hero";
import device_stage from "./volt/device_stage";
import pegboard_hero from "./workshop/pegboard_hero";
import { heldTool, TOOLS } from "./workshop/tools";

const PUBLIC = path.resolve(__dirname, "../../../../../apps/storefront/public");
const example = (look: string, name: string) => `/example-products/looks/${look}/${name}.webp`;
const own = (name: string) => `https://shop.supabase.co/storage/v1/object/public/${name}.jpg`;
const product = (id: string, image_url: string | null, price = 25_000): Product =>
  ({ id, slug: id, name: `منتج ${id}`, price, image_url, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product;

function open(section: { render: unknown; schema: AnySectionDefinition["schema"]; defaultProps: unknown }, products: Product[], props: Record<string, unknown> = {}): HTMLElement {
  const ctx = {
    tenant: { id: "t1", slug: "shop", business_name: "متجر", contact_phone: "07701234567" },
    products,
    categories: [],
    category_product_ids: {},
    runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") },
  } as unknown as SectionRenderContext;
  const Section = section.render as ComponentType<{ props: unknown; ctx: SectionRenderContext }>;
  return render(
    <StoreBaseProvider base="">
      <Section props={section.schema.parse({ ...(section.defaultProps as object), ...props })} ctx={ctx} />
    </StoreBaseProvider>,
  ).container;
}

/** The shopper asked their device for less movement. */
let still = false;
/** Leaves the screen: the watcher of an element that slid out of sight. */
let slideAway: () => void = () => {};
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Taps a product's link; true when the tap was kept from opening the product. */
const tap = (el: Element, detail = 1): boolean => {
  const click = createEvent.click(el, { detail });
  fireEvent(el, click);
  return click.defaultPrevented;
};
const the = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`no ${selector}`);
  return found;
};

beforeEach(() => {
  still = false;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: still && media.includes("reduced-motion"), media, addEventListener() {}, removeEventListener() {} }));
  // Everything is on the screen.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(el: Element) {
        this.seen([{ isIntersecting: true }]);
        if (el.matches("[data-tool]")) slideAway = () => this.seen([{ isIntersecting: false }]);
      }
      disconnect() {}
    },
  );
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Element.prototype.scrollTo = () => {};
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.animate = vi.fn(() => new EventTarget() as Animation);
  HTMLImageElement.prototype.decode = async () => {};
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Volt: the flash", () => {
  const phone = [product("phone", example(VOLT_ID, "phone"))];
  const lit = (page: Element) => the(page, ".vt-slide").hasAttribute("data-lit");

  it("lights the dark room, follows the finger, and goes off again", async () => {
    const page = open(device_stage, phone);
    expect(lit(page)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "شغّل الفلاش" }));
    expect(lit(page)).toBe(true);
    expect(page.textContent).toContain("حرّك الضوة بإصبعك");
    fireEvent.pointerMove(the(page, ".vt-room"), { clientX: 90, clientY: 140 });
    await wait(1500);
    const { style } = the(page, ".vt-slide");
    expect([style.getPropertyValue("--x"), style.getPropertyValue("--y")]).toEqual(["90.0px", "140.0px"]);
    // Said once: the shopper has found out.
    expect(page.textContent).not.toContain("حرّك الضوة بإصبعك");
    fireEvent.click(screen.getByRole("button", { name: "طفّي الفلاش" }));
    expect(lit(page)).toBe(false);
  });

  it("shows the inside of the phone in its light, and fetches it only once the light goes on", () => {
    const page = open(device_stage, phone);
    expect(page.querySelector(".vt-inside")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "شغّل الفلاش" }));
    const inside = the<HTMLImageElement>(page, ".vt-inside img");
    expect(decodeURIComponent(inside.src)).toContain(example(VOLT_ID, "hero-in"));
    expect(existsSync(path.join(PUBLIC, example(VOLT_ID, "hero-in")))).toBe(true);
    // It lies under the dark, over the day: what the light does not reach stays dark.
    const layers = [...the(page, ".vt-room").children].map((el) => el.className.split(" ")[0]);
    expect(layers.indexOf("vt-inside")).toBeGreaterThan(layers.indexOf("vt-scene"));
    expect(layers.indexOf("vt-inside")).toBeLessThan(layers.indexOf("vt-night"));
    // It stays there for the next time, with nothing to load.
    fireEvent.click(screen.getByRole("button", { name: "طفّي الفلاش" }));
    expect(page.querySelector(".vt-inside img")).toBe(inside);
  });

  it("keeps a thumb that goes down at the top of the page for the light, and leaves any other to the page's scroll", async () => {
    const page = open(device_stage, phone);
    const room = the(page, ".vt-room");
    /** One stroke of a finger down the middle; true when the page may not scroll with it. */
    const stroke = (from: number, ...to: number[]): boolean[] => {
      fireEvent.touchStart(room, { touches: [{ clientX: 90, clientY: from }] });
      return to.map((clientY) => {
        const move = createEvent.touchMove(room, { touches: [{ clientX: 90, clientY }], cancelable: true });
        fireEvent(room, move);
        return move.defaultPrevented;
      });
    };
    expect(stroke(100, 140)).toEqual([false]);
    fireEvent.click(screen.getByRole("button", { name: "شغّل الفلاش" }));
    // Once it is the light's, the whole stroke is, back up too.
    expect(stroke(100, 140, 300, 90)).toEqual([true, true, true]);
    await wait(1500);
    expect(the(page, ".vt-slide").style.getPropertyValue("--y")).toBe("90.0px");
    expect(stroke(300, 260, 320)).toEqual([false, false]);
    vi.stubGlobal("scrollY", 240);
    expect(stroke(100, 140)).toEqual([false]);
    await wait(1500);
    // The light is under the finger all the same.
    expect(the(page, ".vt-slide").style.getPropertyValue("--y")).toBe("140.0px");
  });

  it("is on the first photo only, and gone when the merchant turns it off", () => {
    open(device_stage, [...phone, product("tablet", example(VOLT_ID, "tablet"))]);
    expect(screen.getAllByRole("button", { name: "شغّل الفلاش" })).toHaveLength(1);
    cleanup();
    const page = open(device_stage, phone, { torch: false });
    expect(screen.queryByRole("button", { name: "شغّل الفلاش" })).toBeNull();
    expect(page.querySelector(".vt-night")).toBeNull();
  });

  it("opens on our photo while every product is one of our examples, whatever their ids are, and on the shop's own after that", () => {
    const opening = (page: Element) => decodeURIComponent(the<HTMLImageElement>(page, ".vt-room img").src);
    // A new store's examples say so in their ids; a preview shop's have ids like any product's.
    for (const id of ["example-phone", "0b6f1c1e-6a53-8d11-8a20-3c1f5e7a9b01"]) {
      const page = open(device_stage, [product(id, example(VOLT_ID, "phone")), product(`${id}-2`, example(VOLT_ID, "tablet"))]);
      expect(opening(page)).toContain(example(VOLT_ID, "hero"));
      expect(decodeURIComponent(the<HTMLImageElement>(page, ".vt-night img").src)).toContain(example(VOLT_ID, "hero-on"));
      cleanup();
    }
    expect(opening(open(device_stage, [product("a", own("a")), ...phone]))).toContain(own("a"));
  });

  it("leaves room on the screen for the dots under several photos, and gives it to a photo that stands alone", () => {
    const beside = (products: Product[]) => {
      const page = open(device_stage, products);
      const [, phones, computers] = /\[--round:(\d+)px\] lg:\[--round:(\d+)px\]/.exec(the(page, "section").className) ?? [];
      const dots = page.querySelectorAll("button[aria-current]").length;
      cleanup();
      return { dots, phones: Number(phones), computers: Number(computers) };
    };
    const alone = beside([product("a", own("a"))]);
    const several = beside([product("a", own("a")), product("b", own("b"))]);
    expect([alone.dots, several.dots]).toEqual([0, 2]);
    expect(several.phones).toBeGreaterThan(alone.phones);
    expect(several.computers).toBeGreaterThan(alone.computers);
  });

  it("darkens a shop's own photo too, without our night photo over it", () => {
    const page = open(device_stage, [product("a", own("a"))]);
    fireEvent.click(screen.getByRole("button", { name: "شغّل الفلاش" }));
    expect(lit(page)).toBe(true);
    expect(page.querySelector(".vt-night img")).toBeNull();
    // Our phone's inside is nothing to be seen in it.
    expect(page.querySelector(".vt-inside")).toBeNull();
  });
});

describe("Night desk: the strip of light", () => {
  /** The shop's main colour, as the browser hands it to the lamps. */
  let shopColour: HTMLStyleElement;
  beforeEach(() => {
    shopColour = document.head.appendChild(document.createElement("style"));
    shopColour.textContent = ".nd-lamp{color:rgb(255, 122, 26)!important}";
  });
  afterEach(() => shopColour.remove());

  const desk = (props: Record<string, unknown> = {}, products: Product[] = []) => {
    const page = open(scene_hero, products, props);
    const photo = the<HTMLImageElement>(page, ".nd-lamp img");
    const arrive = () => {
      Object.defineProperty(photo, "naturalWidth", { value: 800, configurable: true });
      fireEvent.load(photo);
    };
    const box = the(page, ".nd-room").parentElement!;
    return { page, arrive, box, colour: () => box.style.getPropertyValue("--light") };
  };

  it("lights the desk only once there is a lit desk to show", () => {
    const { box, arrive } = desk();
    expect(box.hasAttribute("data-on")).toBe(false);
    arrive();
    expect(box.hasAttribute("data-on")).toBe(true);
  });

  it("colours the room and the button from one place of the strip", () => {
    const { box, colour } = desk();
    fireEvent.change(screen.getByRole("slider", { name: "غيّر لون الضوة" }), { target: { value: "0.7" } });
    expect(colour()).toBe(lightAt(0.7));
    expect(box.style.getPropertyValue("--pick")).toBe(lightAt(0.7));
    expect(box.style.getPropertyValue("--on-pick")).toBe(wordsAt(0.7));
  });

  it("shows by itself what the strip does, and comes back to the shop's own colour", async () => {
    const { arrive, box, colour } = desk();
    const home = colour();
    arrive();
    await wait(4000);
    expect(colour()).not.toBe(home);
    await wait(2500);
    expect(colour()).toBe(home);
    // The button is the shop's own again too.
    expect(box.style.getPropertyValue("--pick")).toBe("");
  });

  it("goes home at once when the shopper scrolls on, so the shop stands in one light", async () => {
    const { arrive, box, colour } = desk();
    const home = colour();
    arrive();
    await wait(4000);
    expect(colour()).not.toBe(home);
    vi.stubGlobal("scrollY", 300);
    await wait(600);
    expect(colour()).toBe(home);
    expect(box.style.getPropertyValue("--pick")).toBe("");
    cleanup();
    // Who is further down before the show begins sees none.
    const next = desk();
    const paints = vi.spyOn(next.box.style, "setProperty");
    next.arrive();
    await wait(6000);
    expect(paints).not.toHaveBeenCalled();
  });

  it("leaves the light's colour on the button of a black shop, which could not be seen in the dark room", async () => {
    shopColour.textContent = ".nd-lamp{color:rgb(30, 30, 30)!important}";
    const { arrive, box, colour } = desk();
    expect(box.style.getPropertyValue("--pick")).toBe(colour());
    arrive();
    await wait(6500);
    expect(box.style.getPropertyValue("--pick")).toBe(colour());
    expect(box.style.getPropertyValue("--on-pick")).toBe("#000");
  });

  it("takes the light one colour on with a tap on the desk", async () => {
    const { page, colour } = desk();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "0.1" } });
    fireEvent.click(the(page, ".nd-room"));
    await wait(700);
    expect(colour()).toBe(lightAt(0.1 + 0.9 / 6));
  });

  it("does not play by itself for a shopper who asked for less movement, and still answers a tap", async () => {
    still = true;
    const { page, arrive, colour } = desk();
    const home = colour();
    arrive();
    await wait(5000);
    expect(colour()).toBe(home);
    fireEvent.click(the(page, ".nd-room"));
    expect(colour()).not.toBe(home);
  });

  it("stays in the shop's colour when the merchant turns the strip off", async () => {
    const { page, arrive, box, colour } = desk({ light_strip: false });
    arrive();
    const home = colour();
    expect(screen.queryByRole("slider")).toBeNull();
    fireEvent.click(the(page, ".nd-room"));
    await wait(5000);
    expect(colour()).toBe(home);
    expect(box.hasAttribute("data-on")).toBe(true);
  });

  it("writes the shop's own name on the desk's screen, unless the merchant leaves it empty", () => {
    expect(the(desk().page, ".nd-sign").textContent).toBe("متجر");
    cleanup();
    expect(desk({ screen_name: false }).page.querySelector(".nd-sign")).toBeNull();
  });

  describe("on a thing the shop sells", () => {
    const goods = [
      { ...product("screen", own("screen"), 485_000), name: "شاشة 27 إنج" },
      { ...product("stand", own("stand"), 9_000), name: "حامل سماعة" },
      { ...product("headset", own("headset"), 75_000), name: "سماعة كيمنك", stock_quantity: 0 },
      { ...product("mouse", own("mouse"), 49_000), name: "ماوس خفيف" },
      { ...product("second", own("second"), 60_000), name: "ماوس ثاني" },
    ];
    const things = (page: Element) => [...page.querySelectorAll<HTMLElement>("[data-thing]")];
    const plain = (words: string | null | undefined) => words?.replace(/\s+/g, " ");
    const button = (page: Element) => page.querySelector<HTMLAnchorElement>(".nd-held");

    it("waits a small light, one for each that is in stock", () => {
      expect(things(desk({}, goods).page).map((el) => [el.dataset.thing, el.getAttribute("href"), plain(el.getAttribute("aria-label"))])).toEqual([
        ["screen", "/products/screen", "شاشة 27 إنج، 485,000 د.ع"],
        ["mouse", "/products/mouse", "ماوس خفيف، 49,000 د.ع"],
      ]);
      cleanup();
      expect(things(desk({ desk_parts: false }, goods).page)).toEqual([]);
      cleanup();
      expect(things(desk().page)).toEqual([]);
    });

    it("falls alone after a tap, and the button says its name and price; the next tap opens it", () => {
      const { page, box } = desk({}, goods);
      const [display, mouse] = things(page);
      expect(button(page)).toBeNull();
      expect(tap(display!)).toBe(true);
      expect([box.dataset.touched, "held" in box.dataset]).toEqual(["screen", true]);
      expect(plain(button(page)?.textContent)).toBe("شاشة 27 إنج485,000 د.ع");
      expect(button(page)?.getAttribute("href")).toBe("/products/screen");
      expect(tap(display!)).toBe(false);
      // From one to the next.
      expect(tap(mouse!)).toBe(true);
      expect(box.dataset.touched).toBe("mouse");
      expect(button(page)?.getAttribute("href")).toBe("/products/mouse");
      // Enter on the link opens it at once.
      expect(tap(display!, 0)).toBe(false);
    });

    it("comes back to the whole room with a tap beside it, in the colour it had", async () => {
      const { page, box, colour } = desk({}, goods);
      fireEvent.change(screen.getByRole("slider"), { target: { value: "0.5" } });
      tap(things(page)[1]!);
      fireEvent.click(the(page, ".nd-room"));
      await wait(700);
      expect([box.dataset.touched, "held" in box.dataset, colour()]).toEqual(["mouse", false, lightAt(0.5)]);
      expect(button(page)).toBeNull();
      expect(screen.getByRole("link", { name: "ركّب مكتبك" })).toBeTruthy();
      fireEvent.click(the(page, ".nd-room"));
      await wait(700);
      expect(colour()).not.toBe(lightAt(0.5));
    });
  });

  describe("in the rest of the shop", () => {
    const { documentElement: html } = document;
    const lit = () => "deskLight" in html.dataset;
    let shop: HTMLElement;
    beforeEach(() => {
      shop = document.body.appendChild(document.createElement("div"));
      shop.dataset.storeRoot = "";
    });
    afterEach(() => {
      shop.remove();
      delete html.dataset.deskLight;
      html.removeAttribute("style");
    });

    it("comes on once the finger rests on a colour", async () => {
      desk();
      const slider = screen.getByRole("slider");
      fireEvent.change(slider, { target: { value: "0.5" } });
      await wait(150);
      fireEvent.change(slider, { target: { value: "0.69" } });
      await wait(150);
      expect(lit()).toBe(false);
      await wait(100);
      expect(lit()).toBe(true);
      expect(html.style.getPropertyValue("--desk-light")).toBe("rgb(255, 122, 26)");
      expect(html.style.getPropertyValue("--desk-words")).toBe(wordsAt(0.69));
    });

    it("comes on after a tap on the desk, with movement and without", async () => {
      for (const quiet of [false, true]) {
        still = quiet;
        fireEvent.click(the(desk().page, ".nd-room"));
        expect(lit()).toBe(false);
        await wait(900);
        expect(lit()).toBe(true);
        cleanup();
        delete html.dataset.deskLight;
      }
    });

    it("stays the shop's own while the desk shows by itself what the strip does", async () => {
      desk().arrive();
      await wait(7000);
      expect(lit()).toBe(false);
    });

    it("does not show it again to a shopper who has chosen a light", async () => {
      html.dataset.deskLight = "dark";
      const { arrive, colour } = desk();
      const home = colour();
      arrive();
      await wait(4000);
      expect(colour()).toBe(home);
    });

    it("stays the shop's own when the merchant says so", async () => {
      desk({ light_shop: false });
      fireEvent.change(screen.getByRole("slider"), { target: { value: "0.5" } });
      await wait(1000);
      expect(lit()).toBe(false);
    });
  });

  it("never lays the line over a shop's own product", () => {
    const page = open(scene_hero, [product("a", own("a"))], { show_scene: false });
    expect(page.querySelector(".nd-room")).toBeNull();
    const line = the(page, "h1");
    const photo = the(page, "img").closest<HTMLElement>(".nd-on")?.parentElement;
    expect(photo?.contains(line)).toBe(false);
    expect(photo?.className).toMatch(/(^| )flex-1( |$)/);
  });
});

describe("Enamel: the fridge", () => {
  const WIDTH = 1000;
  let film: { onload: (() => void) | null } = { onload: null };
  beforeEach(() => {
    // The door's photos: jsdom loads none and has nothing to draw them on.
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        src = "";
        constructor() {
          film = this;
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage() {} } as never);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(WIDTH);
  });
  const kitchen = async (props: Record<string, unknown> = {}, products: Product[] = []) => {
    const page = open(enamel_hero, products, props);
    await wait(600);
    const arrive = () => act(() => film.onload?.());
    return { page, arrive, isOpen: () => page.querySelector("[data-open]") !== null };
  };
  const door = () => screen.getByRole("button", { name: /الثلاجة$/ });

  it("opens with a tap and shuts with the next, and its name says which", async () => {
    const { arrive, isOpen } = await kitchen();
    arrive();
    await wait(2000);
    expect(isOpen()).toBe(false);
    fireEvent.click(door(), { detail: 1 });
    await wait(1500);
    expect(isOpen()).toBe(true);
    expect(door().getAttribute("aria-label")).toBe("سدّ الثلاجة");
    fireEvent.click(door(), { detail: 1 });
    await wait(1500);
    expect(isOpen()).toBe(false);
  });

  it("follows the finger, and falls back when it was let go too soon", async () => {
    const { arrive, isOpen } = await kitchen();
    arrive();
    await wait(2000);
    const pull = async (to: number) => {
      fireEvent.pointerDown(door(), { clientX: 520, pointerId: 1 });
      fireEvent.pointerMove(door(), { clientX: to, pointerId: 1 });
      fireEvent.pointerUp(door(), { clientX: to, pointerId: 1 });
      await wait(1500);
    };
    await pull(450);
    expect(isOpen()).toBe(false);
    await pull(200);
    expect(isOpen()).toBe(true);
  });

  it("keeps a tap that came before the door's photos did", async () => {
    const { arrive, isOpen } = await kitchen();
    fireEvent.click(door(), { detail: 1 });
    await wait(1500);
    expect(isOpen()).toBe(false);
    arrive();
    await wait(1500);
    expect(isOpen()).toBe(true);
  });

  it("has a second line behind the first, or a sign that stays", async () => {
    const { page } = await kitchen({ open_headline_i18n: { ar: "وهاي جوّاها" } });
    expect([...page.querySelectorAll(".en-face")].map((face) => face.textContent)).toHaveLength(2);
    cleanup();
    expect((await kitchen({ open_headline_i18n: { ar: "" } })).page.querySelectorAll(".en-face")).toHaveLength(1);
  });

  describe("the shop's products on its door", () => {
    const three = [product("a", own("a")), product("b", null), product("c", own("c")), product("d", own("d"))];
    const prints = (page: Element) => [...page.querySelectorAll<HTMLAnchorElement>(".en-front a")];

    it("are the first two with a photo, or the ones the merchant picked, and none when it is turned off", async () => {
      const hrefs = async (props: Record<string, unknown>, products = three) => prints((await kitchen(props, products)).page).map((a) => a.getAttribute("href"));
      expect(await hrefs({})).toEqual(["/products/a", "/products/c"]);
      cleanup();
      expect(await hrefs({ product_ids: ["d"] })).toEqual(["/products/d"]);
      cleanup();
      expect(await hrefs({ door_photos: false })).toEqual([]);
      cleanup();
      expect(await hrefs({}, [])).toEqual([]);
    });

    it("are the low ones before what towers over a shelf, which would hang there as a stripe", async () => {
      const tall = (id: string, height_cm: number) => ({ ...product(id, own(id)), dimensions: { width_cm: 60, height_cm, depth_cm: 65 } }) as Product;
      const hrefs = async (props: Record<string, unknown>, products: Product[]) => prints((await kitchen(props, products)).page).map((a) => a.getAttribute("href"));
      const shop = [tall("fridge", 176), tall("washer", 85), product("fan", own("fan")), tall("freezer", 150)];
      expect(await hrefs({}, shop)).toEqual(["/products/washer", "/products/fan"]);
      cleanup();
      // With nothing else in the shop they hang there all the same, and so does one the merchant picked.
      expect(await hrefs({}, [tall("fridge", 176), tall("freezer", 150)])).toEqual(["/products/fridge", "/products/freezer"]);
      cleanup();
      expect(await hrefs({ product_ids: ["fridge"] }, shop)).toEqual(["/products/fridge"]);
    });

    it("open the product with a tap, and leave the door shut", async () => {
      const { page, arrive, isOpen } = await kitchen({}, three);
      arrive();
      const [print] = prints(page);
      fireEvent.pointerDown(print, { clientX: 300, pointerId: 1 });
      fireEvent.pointerUp(print, { clientX: 300, pointerId: 1 });
      expect(tap(print)).toBe(false);
      await wait(1500);
      expect(isOpen()).toBe(false);
    });

    it("let the finger pull the door by them, turn with it, and do not open the product then", async () => {
      const { page, arrive, isOpen } = await kitchen({}, three);
      arrive();
      await wait(2000);
      const [print] = prints(page);
      const front = the(page, ".en-front");
      const shut = front.style.transform;
      fireEvent.pointerDown(print, { clientX: 520, pointerId: 1 });
      fireEvent.pointerMove(print, { clientX: 400, pointerId: 1 });
      await wait(50);
      expect(front.style.transform).not.toBe(shut);
      fireEvent.pointerMove(print, { clientX: 200, pointerId: 1 });
      fireEvent.pointerUp(print, { clientX: 200, pointerId: 1 });
      expect(tap(print)).toBe(true);
      await wait(1500);
      expect(isOpen()).toBe(true);
      // The door stands edge on: nobody can see or tap what hangs on its front.
      expect(front.style.visibility).toBe("hidden");
    });
  });

  it("stands the shop's own products in the window when the merchant turns the kitchen off", async () => {
    const page = open(enamel_hero, [product("a", own("a")), product("b", own("b"))], { show_scene: false });
    expect(page.querySelector("canvas")).toBeNull();
    expect(page.querySelectorAll(".en-panel img")).toHaveLength(2);
  });
});

describe("Livery: the car", () => {
  const lit = (page: Element) => the(page, ".lv-lamps").classList.contains("is-lit");
  const plate = () => screen.getByLabelText<HTMLInputElement>("سيارتك");
  const road = async () => {
    const page = open(car_picker, []);
    await wait(500);
    vi.mocked(Element.prototype.animate).mockClear();
    return page;
  };

  it("blinks and keeps its lights on once the shopper has said their car", async () => {
    const page = await road();
    fireEvent.focus(plate());
    fireEvent.change(plate(), { target: { value: "كيا" } });
    // Not at every letter on the way there.
    expect(Element.prototype.animate).not.toHaveBeenCalled();
    expect(lit(page)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "كيا سبورتج" }));
    expect(Element.prototype.animate).toHaveBeenCalledTimes(1);
    expect(lit(page)).toBe(true);
  });

  it("answers a car that was typed and left, and goes dark when it is taken back", async () => {
    const page = await road();
    fireEvent.focus(plate());
    fireEvent.change(plate(), { target: { value: "فورد فيوجن" } });
    fireEvent.blur(plate());
    expect(lit(page)).toBe(true);
    fireEvent.focus(plate());
    fireEvent.change(plate(), { target: { value: "" } });
    expect(lit(page)).toBe(false);
  });

  it("has its lights on for a shopper who said their car another day", async () => {
    window.localStorage.setItem("schn-my-car", JSON.stringify({ name: "كيا سبورتج", year: "2018" }));
    expect(lit(await road())).toBe(true);
  });

  it("takes a tap on the car itself, and does not blink for a shopper who asked for less movement", async () => {
    still = true;
    const page = await road();
    fireEvent.click(screen.getByRole("button", { name: "شغّل لايتات السيارة" }));
    expect(lit(page)).toBe(true);
    act(() => sayCar({ name: "كيا سبورتج", year: "" }));
    expect(Element.prototype.animate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "طفّي لايتات السيارة" }));
    expect(lit(page)).toBe(false);
  });

  it("leaves the road for the shop's first product when the merchant turns it off", () => {
    const page = open(car_picker, [product("mats", own("mats"))], { show_scene: false });
    expect(page.querySelector(".lv-shot")).toBeNull();
    expect(page.innerHTML).toContain(encodeURIComponent(own("mats")));
    expect(plate()).toBeTruthy();
  });
});

describe("Workshop: the tool wall", () => {
  const NAMES = ["drill", "screwdrivers", "saw", "pliers", "hammer"];
  const tools = NAMES.map((name, i) => product(name, example(WORKSHOP_ID, name), (i + 1) * 10_000));
  const onWall = (page: Element, id: string) => the<HTMLAnchorElement>(page, `[data-tool="${id}"]`);
  const button = (page: Element) => the<HTMLAnchorElement>(page, ".ws-act a");
  const inCart = (id: string): CartItem => ({ product_id: id, variant_id: null, variant_name: null, name: `منتج ${id}`, price: 25_000, quantity: 1, image_url: null });

  /** The faults of a computer's wall: what leaves it and what covers another. */
  const apart = (page: Element): string => {
    // The wall is at most 1.12 times as wide as it is tall (--W in css.ts): there they hang closest.
    const [W, H] = [112, 100];
    const boxes = [...page.querySelectorAll<HTMLElement>(".ws-item")].map(({ style }) => {
      const [x, y, size] = ["--x", "--y", "--size"].map((name) => Number.parseFloat(style.getPropertyValue(name))) as [number, number, number];
      return { left: (x / 100) * W, top: (y / 100) * H, side: size * W };
    });
    const clear = (a: (typeof boxes)[0], b: (typeof boxes)[0]) => a.left + a.side <= b.left + 0.5 || a.top + a.side <= b.top + 0.5;
    return boxes
      .flatMap((a, i) => [
        ...(a.left >= 0 && a.left + a.side <= W && a.top >= 0 && a.top + a.side <= H ? [] : [`${i} leaves the wall`]),
        ...boxes.flatMap((b, j) => (j > i && !clear(a, b) && !clear(b, a) ? [`${i} covers ${j}`] : [])),
      ])
      .join(", ");
  };

  it("takes a tool off with one tap and opens it with the second", () => {
    const page = open(pegboard_hero, tools);
    expect(button(page).getAttribute("href")).toBe("/products");
    expect(tap(onWall(page, "saw"))).toBe(true);
    expect(onWall(page, "saw").className).toContain("is-up");
    // The button under the wall now sells the tool in the hand.
    expect(button(page).textContent).toMatch(/منتج saw.*30,000/);
    expect(button(page).getAttribute("href")).toBe(onWall(page, "saw").getAttribute("href"));
    expect(tap(onWall(page, "saw"))).toBe(false);
  });

  it("holds one tool at a time, and hangs it back with a tap on the wall or when it slides away", () => {
    const page = open(pegboard_hero, tools);
    tap(onWall(page, "saw"));
    tap(onWall(page, "drill"));
    expect([...page.querySelectorAll(".is-up")].map((t) => t.getAttribute("data-tool"))).toEqual(["drill"]);
    fireEvent.click(the(page, ".ws-sheet"));
    expect(page.querySelector(".is-up")).toBeNull();
    expect(button(page).getAttribute("href")).toBe("/products");
    tap(onWall(page, "drill"));
    act(() => slideAway());
    expect(page.querySelector(".is-up")).toBeNull();
  });

  it("hangs the first tool half off its painted place, until a tool is taken", () => {
    const page = open(pegboard_hero, tools);
    const off = () => [...page.querySelectorAll(".is-off")].map((t) => t.getAttribute("data-tool"));
    const after = (id: string) => onWall(page, id).style.getPropertyValue("--after");
    expect(off()).toEqual(["drill"]);
    // They land one after another.
    expect([after("drill"), after("screwdrivers")]).toEqual(["420ms", "550ms"]);
    tap(onWall(page, "saw"));
    expect(off()).toEqual([]);
    // The first goes home at once, from where it hung.
    expect(after("drill")).toBe("0s");
    expect(onWall(page, "drill").style.getPropertyValue("--start")).toBe("var(--off)");
    fireEvent.click(the(page, ".ws-sheet"));
    expect(off()).toEqual([]);
    expect(after("saw")).toBe("0s");
  });

  it("opens a tool at once from the keyboard or in a new tab", () => {
    const page = open(pegboard_hero, tools);
    expect(tap(onWall(page, "saw"), 0)).toBe(false);
    expect(onWall(page, "saw").getAttribute("aria-label")).toBe("منتج saw");
    expect(page.querySelector(".is-up")).toBeNull();
  });

  it("leaves the place of a tool that is in the cart empty, with a tag on its hook, and a shop's own photo hanging behind that tag", async () => {
    await useCart.persist.rehydrate();
    const page = open(pegboard_hero, [...tools.slice(0, 4), product("print", own("print"))]);
    const tag = (id: string) => onWall(page, id).querySelector(".ws-taken")?.textContent;
    act(() => useCart.setState({ items: [inCart("saw"), inCart("print")] }));
    expect([...page.querySelectorAll("[data-tool]")].filter((el) => el.querySelector(".ws-taken")).map((el) => el.getAttribute("data-tool"))).toEqual(["saw", "print"]);
    expect(tag("saw")).toBe("بالسلة");
    expect(onWall(page, "saw").getAttribute("aria-label")).toBe("منتج saw، بالسلة");
    expect(onWall(page, "saw").classList).toContain("is-gone");
    expect(onWall(page, "print").classList).not.toContain("is-gone");
    // A tap brings it back into the hand; hung back, its place is empty again.
    tap(onWall(page, "saw"));
    expect(onWall(page, "saw").classList).toContain("is-up");
    expect(tag("saw")).toBeUndefined();
    fireEvent.click(the(page, ".ws-sheet"));
    expect(tag("saw")).toBe("بالسلة");
    act(() => useCart.setState({ items: [] }));
    expect(page.querySelector(".ws-taken, .is-gone")).toBeNull();
  });

  it("holds every example tool on pins inside its own picture, before its painted place", () => {
    for (const [name, { pins, from, to }] of Object.entries(TOOLS)) {
      expect(existsSync(path.join(PUBLIC, example(WORKSHOP_ID, name))), name).toBe(true);
      expect(existsSync(path.join(PUBLIC, heldTool(example(WORKSHOP_ID, name))?.place ?? "?")), `${name}'s place`).toBe(true);
      for (const [x, y] of pins) expect(x / 100 >= from && x / 100 <= to && y > 0 && y < 100, `${name}: a pin at ${x}, ${y}`).toBe(true);
    }
    const page = open(pegboard_hero, tools);
    expect(page.querySelectorAll(".ws-hook")).toHaveLength(0);
    expect(onWall(page, "pliers").querySelectorAll(".ws-pin")).toHaveLength(TOOLS.pliers!.pins.length);
  });

  it("hangs the five drawn to hang together each on its own spot, whatever order the shop lists them in", () => {
    const more = ["toolbox", "tape", "spanners"].map((name) => product(name, example(WORKSHOP_ID, name)));
    const page = open(pegboard_hero, [...more, ...[...tools].reverse()]);
    const spots = [...page.querySelectorAll<HTMLElement>("[data-tool]")].map((el) => [el.dataset.tool!, Number.parseFloat(el.style.getPropertyValue("--x"))]);
    expect(Object.fromEntries(spots)).toEqual(Object.fromEntries(NAMES.map((name) => [name, TOOLS[name]!.spot![0]])));
  });

  it("gives any other five squares of their own", () => {
    const others = ["toolbox", "tape", "spanners", "drill", "saw"].map((name) => product(name, example(WORKSHOP_ID, name)));
    const page = open(pegboard_hero, [...others, ...tools.slice(3)], { product_ids: others.map((p) => p.id) });
    expect(apart(page)).toBe("");
  });

  it.each([1, 2, 3, 4, 5])("hangs %i photos of the shop's own as prints that never cover one another", (count) => {
    const page = open(pegboard_hero, Array.from({ length: count }, (_, i) => product(`p${i}`, own(`p${i}`))));
    const prints = [...page.querySelectorAll<HTMLElement>(".ws-item.is-print")];
    expect(prints).toHaveLength(count);
    expect(prints.every((print) => print.hasAttribute("data-takes-shape"))).toBe(true);
    expect(page.querySelectorAll(".ws-hook")).toHaveLength(count);
    expect(apart(page)).toBe("");
  });
});
