// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchPhotos } from "./photo-flight";

const OUD = "/products/oud";

/** A square picture as next/image asks for it, in the box it has on the page. */
const photo = (file: string, width: number, box: string) =>
  `<img src="/_next/image?url=%2Fp%2F${file}.webp&w=${width}" data-box="${box}" style="object-fit:cover;object-position:50% 50%">`;
const corners = ["top-left", "top-right", "bottom-right", "bottom-left"].map((corner) => `border-${corner}-radius:16px`).join(";");
/** A card's photo is twice as wide as high here, with round corners: the picture is cut off above and below. */
const card = (box = "20,200,200,100", href = OUD, file = "oud") =>
  `<article><a href="${href}"><div data-box="${box}" style="overflow-x:hidden;${corners}">${photo(file, 640, box)}</div><b>عطر</b><i role="button">+</i></a><button>+</button></article>`;
/** The product page: the main photo and the row under it. */
const product = (box = "0,60,400,400", file = "oud") =>
  `<section data-section-type="pdp_gallery">${photo(file, 1080, box)}${photo("oud", 64, "0,470,64,64")}</section>`;

/** How the copy, laid out as big as the product page shows it, lies on the card and on the page. */
const ON_CARD = "translate(20px,90px) scale(0.5,0.5) inset(100px 0px 100px 0px round 32px 32px 32px 32px)";
const ON_PAGE = "translate(0px,0px) scale(1,1) inset(0px 0px 0px 0px round 0px 0px 0px 0px)";

function find(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`The page has no ${selector}`);
  return found;
}
const flying = () => document.querySelectorAll("[data-photo-flight]").length;
const copy = () => find("[data-photo-flight] img") as HTMLImageElement;
/** What the copy lies in and moves with. */
const sheet = () => find("[data-photo-flight] div:has(> img)");

let moves: { element: Element; frames: Record<string, unknown[]>; fill: string }[] = [];
/** Where the flight in the air started and where it goes. */
const way = () => {
  const [move, cut] = moves.filter(({ element }) => element === sheet());
  return [0, 1].map((end) => `${move.frames.transform[end]} ${cut.frames.clipPath[end]}`);
};

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Next.js puts the next page there at once: its address and its content. */
function show(path: string, page: string) {
  history.pushState(null, "", path);
  find("main").innerHTML = page;
}
/** A link of Next.js keeps the browser from following it, unless the shopper wants a new tab. */
function tap(selector = "article b", newTab = false) {
  const take = (event: Event) => event.preventDefault();
  // jsdom would try to follow the link: kept from it as well, but only after the watcher has seen the tap.
  (newTab ? window : find("main")).addEventListener("click", take, { once: true });
  find(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: newTab }));
}
const scrollCardTo = (top: number) =>
  document.querySelectorAll<HTMLElement>("article [data-box]").forEach((part) => (part.dataset.box = `20,${top},200,100`));
let browser: EventTarget;
/** The browser says that it goes back while the old page is still there. */
function back(page: string, { navigationType = "traverse", hasUAVisualTransition = false } = {}) {
  browser.dispatchEvent(Object.assign(new Event("navigate"), { navigationType, hasUAVisualTransition }));
  show("/", page);
}

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "requestAnimationFrame", "cancelAnimationFrame", "setTimeout"] });
  // jsdom lays nothing out: every element gets the box its data-box names.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [x, y, width, height] = (this.getAttribute("data-box") ?? "0,0,0,0").split(",").map(Number);
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON: () => "" };
  });
  const size = function (this: HTMLImageElement) {
    return Number(/w=(\d+)/.exec(this.src)?.[1]);
  };
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockImplementation(function (this: HTMLImageElement) {
    return !this.closest("[data-loading]");
  });
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockImplementation(size);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockImplementation(function (this: HTMLImageElement) {
    return this.naturalWidth * Number(this.dataset.tall ?? 1);
  });
  vi.spyOn(HTMLImageElement.prototype, "currentSrc", "get").mockImplementation(function (this: HTMLImageElement) {
    return this.src;
  });
  // The page's own picture has loaded 100 ms after it was asked for.
  HTMLImageElement.prototype.decode = () => new Promise((done) => setTimeout(done, 100));
  Element.prototype.getAnimations = () => [];
  Element.prototype.animate = vi.fn(function (this: Element, frames: Record<string, unknown[]>, { duration = 0, delay = 0, fill = "none" }) {
    moves.push({ element: this, frames, fill });
    const start = performance.now();
    return {
      get currentTime() {
        return performance.now() - start;
      },
      effect: { getComputedTiming: () => ({ progress: Math.min(1, (performance.now() - start) / duration) }) },
      finished: new Promise<void>((done) => setTimeout(done, delay + duration)),
    };
  }) as unknown as Element["animate"];
  browser = new EventTarget();
  vi.stubGlobal("navigation", browser);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("innerWidth", 400);
  vi.stubGlobal("innerHeight", 800);
  document.body.innerHTML = "<main></main>";
  show("/", card());
  stop = watchPhotos();
});
afterEach(() => {
  // Whatever is in the air then: nothing stays behind.
  stop();
  expect(flying()).toBe(0);
  expect(document.querySelectorAll('img[style*="visibility"]')).toHaveLength(0);
  expect(document.documentElement.getAttribute("style") ?? "").toBe("");
  moves = [];
  for (const [type, name] of [[Element, "animate"], [Element, "getAnimations"], [HTMLImageElement, "decode"]] as const) Reflect.deleteProperty(type.prototype, name);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a tapped product's photo", () => {
  it("grows from its card into the page's main photo once the page is there, and leaves that in its place", async () => {
    tap();
    await pass(200);
    expect(flying()).toBe(0);
    show(OUD, product());
    await pass(16);
    expect(way()).toEqual([ON_CARD, ON_PAGE]);
    const layer = find("[data-photo-flight]");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.style.pointerEvents).toBe("none");
    expect(find("section img").style.visibility).toBe("hidden");
    // A browser that starts it a frame late shows its start until then, not the copy at full size.
    expect(moves.filter(({ element }) => element === sheet()).map(({ fill }) => fill)).toEqual(["both", "both", "forwards"]);
    // No look has laid a light of its own over this photo.
    expect(sheet().children).toHaveLength(1);
    // The real photo is there before the copy has gone.
    await pass(400);
    expect(flying()).toBe(1);
    expect(find("section img").style.visibility).toBe("");
    await pass(200);
    expect(flying()).toBe(0);
  });

  it("stands in for the page's own picture until that has loaded", async () => {
    tap();
    show(OUD, product());
    await pass(16);
    expect(find("section img").style.backgroundImage).toContain("w=640");
    expect(copy().src).toContain("w=640");
    await pass(100);
    expect(find("section img").style.backgroundImage).toBe("");
    expect(copy().src).toContain("w=1080");
  });

  it("wears the light a look lays over the page's photo", async () => {
    tap();
    show(OUD, `<div style="--photo-light:rgb(10, 40, 255)">${product()}</div>`);
    await pass(16);
    const light = copy().nextElementSibling as HTMLElement;
    expect([light.style.background, light.style.position, light.style.cssText.includes("mix-blend-mode: hue")]).toEqual(["rgb(10, 40, 255)", "absolute", true]);
  });

  it("keeps its own shape where the page's photo, still loading, does not have that yet", async () => {
    document.images[0].dataset.tall = "2";
    tap();
    show(OUD, product().replace("object-fit:cover", "object-fit:fill"));
    await pass(16);
    expect(way()).toEqual([
      "translate(20px,-10px) scale(0.5,0.5) inset(300px 0px 300px 0px round 32px 32px 32px 32px)",
      "translate(0px,0px) scale(1,1) inset(0px 0px 400px 0px round 0px 0px 0px 0px)",
    ]);
    expect(find("section img").style.backgroundSize).toBe("100%");
  });

  it("lands where the picture lies, also when only its box changes once the photo is there", async () => {
    tap();
    show(OUD, product("0,40,400,440").replace("object-fit:cover", "object-fit:contain"));
    await pass(16);
    expect(way()[1]).toBe(ON_PAGE);
    find("section img").dataset.box = "0,60,400,400";
    await pass(300);
    expect(find("[data-photo-flight] > div").style.transform).toBe("translate(0px,0px)");
  });

  it("turns with a photo that a look has hung at an angle", async () => {
    tap();
    // The page's photo, 400 by 400, turned by 30 degrees: the upright box around it is that much larger.
    show(OUD, product("-73.2,-13.2,546.4,546.4").replace("object-fit:cover", "object-fit:cover;rotate:30deg"));
    Object.defineProperties(find("section img"), { offsetWidth: { value: 400 }, offsetHeight: { value: 400 } });
    await pass(16);
    const [start, end] = way().map((pose) => pose.replace(/-?\d+\.\d+/g, (length) => String(Math.round(Number(length)) || 0)));
    expect(start).toBe(ON_CARD.replace("scale(0.5,0.5)", "scale(1,1)"));
    expect(end).toBe(ON_PAGE.replace(" scale", " translate(200px,200px) rotate(30deg) translate(-200px,-200px) scale"));
  });

  it("leaves a round plate as the circle it was", async () => {
    show("/", card("20,200,100,100").replaceAll("radius:16px", "radius:50%"));
    tap();
    show(OUD, product());
    await pass(16);
    expect(way()).toEqual(["translate(20px,140px) scale(0.25,0.25) inset(0px 0px 0px 0px round 200px 200px 200px 200px)", ON_PAGE]);
  });

  it("starts from where the shopper has scrolled its card to", async () => {
    tap();
    scrollCardTo(110);
    await pass(16);
    show(OUD, product());
    await pass(16);
    expect(way()).toEqual([ON_CARD.replace("90px", "0px"), ON_PAGE]);
  });

  it.each([[200, 1], [300, 0]])("waits for the page's photo, but not long: %i ms after the page, %i in the air", async (late, flights) => {
    tap();
    show(OUD, "<p>…</p>");
    await pass(late);
    find("main").innerHTML = product();
    await pass(32);
    expect(flying()).toBe(flights);
  });

  it("gives way to the next tap, and to a page that comes in between", async () => {
    tap();
    show(OUD, product() + card("20,600,200,100", "/products/rose", "rose"));
    await pass(100);
    tap();
    expect(flying()).toBe(0);
    show("/products/rose", product("0,60,400,400", "rose"));
    await pass(16);
    expect(flying()).toBe(1);
    expect(copy().src).toContain("rose");
    show("/cart", "<p>…</p>");
    await pass(16);
    expect(flying()).toBe(0);
  });

  it("finds the page's sections standing in their places", async () => {
    const Entrance = class {
      finish = vi.fn();
    };
    vi.stubGlobal("CSSTransition", Entrance);
    const entrance = new Entrance();
    const endless = { finish: vi.fn(() => { throw new Error("An animation without an end cannot be finished"); }) };
    Element.prototype.getAnimations = function (this: Element) {
      return (this.matches(".schn-section") ? [entrance, endless] : []) as unknown as Animation[];
    };
    tap();
    show(OUD, `<div class="schn-section reveal-init" data-box="0,60,400,700">${product()}</div><div class="schn-section reveal-init" data-box="0,900,400,300"></div>`);
    await pass(16);
    expect(flying()).toBe(1);
    expect(entrance.finish).toHaveBeenCalledTimes(1);
    expect(moves.find(({ element }) => element.matches(".schn-section"))).toMatchObject({ frames: { opacity: [0, 1] }, fill: "backwards" });
    // The one further down keeps its entrance for when the shopper gets there.
    expect([...document.querySelectorAll(".schn-section")].map((section) => section.classList.contains("reveal-init"))).toEqual([false, true]);
  });

  it.each<[string, () => void | Promise<unknown>]>([
    ["a new tab was asked for", () => tap("article b", true)],
    ["the tap was for the card's add button", () => tap("article button")],
    ["the tap was for a button inside the link", () => tap("article i")],
    ["its photo is still loading", () => { find("article").dataset.loading = ""; tap(); }],
    ["another product's card shows the same photo", () => { find("main").innerHTML = `<a href="${OUD}"><b>عطر</b></a>${card(undefined, "/products/rose")}`; tap("a b"); }],
    ["the page takes longer than a second", () => { tap(); return pass(1020); }],
    ["the shopper has scrolled it away by then", () => { tap(); scrollCardTo(-400); return pass(16); }],
  ])("stays where it is when %s", async (_, scene) => {
    await scene();
    show(OUD, product());
    await pass(300);
    expect(flying()).toBe(0);
  });

  it.each([
    ["shows another photo", product("0,60,400,400", "rose")],
    ["shows only its upper edge", product("0,700,400,400")],
    ["has it in a section further down that is not laid out yet", `<div data-lazy data-box="0,900,400,600">${product()}</div>`],
    ["shows it only small", product("0,60,120,120")],
  ])("does not fly to a page that %s", async (_, page) => {
    tap();
    show(OUD, page);
    await pass(300);
    expect(flying()).toBe(0);
  });
});

describe("on the way back", () => {
  beforeEach(() => show(OUD, product()));

  it("the photo returns to its card", async () => {
    back(card());
    await pass(16);
    expect(way()).toEqual([ON_PAGE, ON_CARD]);
    expect(find("article img").style.visibility).toBe("hidden");
    await pass(500);
    expect(flying()).toBe(0);
  });

  it("it returns to the card that was tapped when the page shows the product twice", async () => {
    show("/", card("20,100,200,100") + `<aside>${card()}</aside>`);
    tap("aside b");
    show(OUD, product());
    await pass(1000);
    back(card("20,100,200,100") + card());
    await pass(16);
    expect(way()).toEqual([ON_PAGE, ON_CARD]);
  });

  it("another photo of the product finds the same card", async () => {
    show(OUD, product("0,60,400,400", "oud-back"));
    back(card());
    await pass(16);
    expect(way()).toEqual([ON_PAGE, ON_CARD]);
    expect(copy().src).toContain("oud-back");
  });

  it("caught in the air, it turns around where it is", async () => {
    show("/", card());
    tap();
    show(OUD, product());
    await pass(100);
    const caught = copy();
    sheet().style.transform = "matrix(0.8, 0, 0, 0.8, 8, 36)";
    back(card());
    expect(flying()).toBe(0);
    await pass(16);
    expect(copy()).toBe(caught);
    expect(way()[0]).toContain("matrix(0.8, 0, 0, 0.8, 8, 36)");
    expect(way()[1]).toBe(ON_CARD);
  });

  it("it keeps its place on the screen when the page shifts by itself, and makes up for that on the way", async () => {
    back(card());
    await pass(16);
    const layer = find("[data-photo-flight]");
    const course = find("[data-photo-flight] > div");
    const shift = (scroll: number, box: string) => {
      vi.stubGlobal("scrollY", scroll);
      document.images[0].dataset.box = box;
      return pass(16);
    };
    // The shopper scrolls: the layer is part of the page and goes along.
    await shift(20, "20,180,200,100");
    expect([layer.style.transform, course.style.transform]).toEqual(["translateY(0px)", "translate(0px,0px)"]);
    // The sections above grew by 40, and the page was scrolled by as much.
    await shift(60, "20,180,200,100");
    expect([layer.style.transform, course.style.transform]).toEqual(["translateY(40px)", "translate(0px,0px)"]);
    // They grew by 100 more: the card is that much lower now. The layer, which cuts off what leaves the screen, stays.
    await shift(60, "20,280,200,100");
    expect(layer.style.transform).toBe("translateY(40px)");
    const down = () => Number(/,([\d.]+)px/.exec(course.style.transform)?.[1]);
    expect(down()).toBeGreaterThan(5);
    expect(down()).toBeLessThan(20);
    // The card zooms its photo under the mouse: that is no shift.
    await shift(60, "10,275,220,110");
    expect(course.style.transform).toMatch(/^translate\(0px,/);
    await pass(300);
    expect(down()).toBeGreaterThan(70);
    expect(down()).toBeLessThanOrEqual(100);
  });

  it.each([
    ["the phone's own swipe has shown the way", card(), { hasUAVisualTransition: true }],
    ["it was a step forward", card(), { navigationType: "push" }],
    ["the card is not on the screen", card("20,900,200,100"), {}],
    ["only another product has this photo", card(undefined, "/products/rose"), {}],
  ])("nothing flies when %s", async (_, page, step) => {
    back(page, step);
    await pass(300);
    expect(flying()).toBe(0);
  });
});

describe("who sees it", () => {
  it("nobody once it has been stopped", async () => {
    tap();
    stop();
    show(OUD, product());
    await pass(16);
    expect(flying()).toBe(0);
    back(card());
    await pass(16);
    expect(flying()).toBe(0);
  });

  const phone = (traits: object) => vi.stubGlobal("navigator", { hardwareConcurrency: 8, ...traits });
  it.each<[string, number, () => void]>([
    ["a phone with 4 GB and 8 cores", 1, () => phone({ deviceMemory: 4, hardwareConcurrency: 8 })],
    ["an iPhone, which does not tell its memory", 1, () => phone({ hardwareConcurrency: 4 })],
    ["a phone with 2 GB", 0, () => phone({ deviceMemory: 2, hardwareConcurrency: 8 })],
    ["a phone with 4 GB and 4 cores", 0, () => phone({ deviceMemory: 4, hardwareConcurrency: 4 })],
    ["a phone with 2 cores", 0, () => phone({ hardwareConcurrency: 2 })],
    ["a shopper who saves data", 0, () => phone({ connection: { saveData: true } })],
    ["a shopper who asks for less motion", 0, () => vi.stubGlobal("matchMedia", () => ({ matches: true }))],
    ["a shop with its motion off", 0, () => { find("main").dataset.bkMotion = "reduce"; }],
  ])("%s: %i", async (_, flights, scene) => {
    scene();
    tap();
    show(OUD, product());
    await pass(16);
    expect(flying()).toBe(flights);
    back(card());
    await pass(16);
    expect(flying()).toBe(flights);
  });
});
