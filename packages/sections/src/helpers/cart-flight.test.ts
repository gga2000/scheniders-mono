// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@scheniders/shared";
import { cartFlight } from "./cart-bump";
import { watchCartAdds } from "./cart-flight";
import { useCart } from "./cart-store";

const LINE: CartItem = {
  product_id: "11111111-1111-4111-8111-111111111111",
  variant_id: null,
  name: "عطر",
  variant_name: null,
  price: 25000,
  quantity: 1,
  image_url: "https://x.supabase.co/storage/v1/object/public/p/oud.webp",
  base_price: 25000,
};

const flying = () => document.querySelectorAll("[data-cart-flight]").length;
let stop: () => void;
let land: (() => void)[] = [];
let still = false;

/** jsdom lays nothing out: every element gets the box its data-box names. */
function layOut() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [x, y, w, h] = (this.getAttribute("data-box") ?? "0,0,0,0").split(",").map(Number);
    return { x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h, toJSON: () => "" };
  });
}

function page({ cart = "300,10,44,44", photo = "/_next/image?url=https%3A%2F%2Fx.supabase.co%2Fstorage%2Fv1%2Fobject%2Fpublic%2Fp%2Foud.webp&w=640", motion = "full" } = {}) {
  document.body.innerHTML = `<div data-bk-motion="${motion}"><header><a href="/cart" data-box="${cart}">cart</a></header><img data-box="20,200,160,160" src="${photo}"></div>`;
  const image = document.images[0];
  Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 640 } });
}

beforeEach(() => {
  layOut();
  still = false;
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
  vi.stubGlobal("DOMRect", class { constructor(public x: number, public y: number, public width: number, public height: number) {} });
  Element.prototype.animate = vi.fn(() => ({ finished: new Promise<void>((done) => land.push(done)) }) as unknown as Animation);
  cartFlight.landsAt = 0;
  cartFlight.answered = null;
  useCart.setState({ items: [] });
  stop = watchCartAdds();
});
afterEach(async () => {
  stop();
  land.forEach((done) => done());
  land = [];
  await Promise.resolve();
  expect(flying()).toBe(0);
  Reflect.deleteProperty(Element.prototype, "animate");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cart flight", () => {
  it("sends a copy of the photo the page shows, hidden from screen readers, and tells the badge when it lands", () => {
    page();
    useCart.getState().addItem(LINE);
    const flight = document.querySelector("[data-cart-flight]");
    expect(flight?.getAttribute("aria-hidden")).toBe("true");
    expect(flight?.querySelector("img")?.src).toContain("oud.webp");
    expect(cartFlight.landsAt).toBeGreaterThan(performance.now());
    // The piece is in the cart from the tap, not from the landing.
    expect(useCart.getState().getItemCount()).toBe(1);
  });

  it("the copy wears the light a look lays over the photo", () => {
    page();
    document.images[0].style.setProperty("--photo-light", "rgb(10, 40, 255)");
    useCart.getState().addItem(LINE);
    const light = document.querySelector("[data-cart-flight] img")?.nextElementSibling as HTMLElement;
    expect(light.style.background).toBe("rgb(10, 40, 255)");
  });

  it("the copy lifts off at the angle a look has hung the photo at", () => {
    page();
    const photo = document.images[0];
    // 160 by 160, turned by 30 degrees: the upright box around it is that much larger.
    photo.dataset.box = "-9.3,170.7,218.6,218.6";
    photo.style.rotate = "30deg";
    Object.defineProperties(photo, { offsetWidth: { value: 160 }, offsetHeight: { value: 160 } });
    useCart.getState().addItem(LINE);
    const { left, top, width, height } = (document.querySelector("[data-cart-flight]") as HTMLElement).style;
    expect([left, top, width, height].map((length) => Math.round(parseFloat(length)))).toEqual([20, 200, 160, 160]);
    const starts = vi.mocked(Element.prototype.animate).mock.calls.map(([frames]) => (Array.isArray(frames) ? frames[0].transform : ""));
    expect(starts).toContain("scale(1) rotate(30deg)");
  });

  it.each([
    ["the shopper's phone asks for less motion", () => { still = true; page(); }],
    ["the merchant turned motion off", () => page({ motion: "reduce" })],
    ["the cart is scrolled away", () => page({ cart: "300,-200,44,44" })],
    ["the page shows no photo of the piece", () => page({ photo: "/other.webp" })],
  ])("nothing flies when %s", (_, scene) => {
    scene();
    useCart.getState().addItem(LINE);
    expect(flying()).toBe(0);
    expect(useCart.getState().getItemCount()).toBe(1);
  });

  it("a scene of the page that answers the add itself needs no copy, for its own piece only", () => {
    page();
    cartFlight.answered = (id) => id === LINE.product_id;
    useCart.getState().addItem(LINE);
    expect(flying()).toBe(0);
    useCart.getState().addItem({ ...LINE, product_id: "22222222-2222-4222-8222-222222222222" });
    expect(flying()).toBe(1);
  });

  it("a sheet that slides out while its piece is added still shows the photo: the copy lifts off from the page", () => {
    page();
    // Nearer to the finger than the page's own, in a dialog that was just closed.
    const sheet = document.createElement("dialog");
    sheet.innerHTML = `<img data-box="0,0,90,120" src="${document.images[0].src}">`;
    document.body.append(sheet);
    Object.defineProperties(sheet.firstElementChild, { complete: { value: true }, naturalWidth: { value: 640 } });
    useCart.getState().addItem(LINE);
    const { left, top } = (document.querySelector("[data-cart-flight]") as HTMLElement).style;
    expect([left, top]).toEqual(["20px", "200px"]);
  });

  it("a quantity change in the cart is not an add, and fast taps send three at most", () => {
    page();
    useCart.getState().addItem(LINE);
    useCart.getState().updateQuantity(LINE.product_id, null, 4);
    expect(flying()).toBe(1);
    for (let i = 0; i < 5; i++) useCart.getState().addItem(LINE);
    expect(flying()).toBe(3);
  });
});
