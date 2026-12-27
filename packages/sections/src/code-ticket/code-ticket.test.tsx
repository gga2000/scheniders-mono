// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscountCode, OfferRule } from "@scheniders/shared";
import cart_summary from "../cart_summary";
import { IRAQ_DRAFT_CART_SUMMARY_BASE, pageCtx } from "../_cart-checkout-fixtures";
import { mountInStore, withCart } from "../_cart-checkout-test-utils";
import { useCart } from "../helpers/cart-store";
import { whatItGives, worksFrom } from "./what-it-gives";

const EID10: DiscountCode = { code: "EID10", kind: "percent", value: 10 };
const oud = (quantity: number) => ({ product_id: "oud", variant_id: null, variant_name: null, name: "عود", price: 25_000, quantity, image_url: null });

let still = false;
/** Lets everything that moves arrive. */
let arrive: () => Promise<void>;
beforeEach(() => {
  still = false;
  const landings: (() => void)[] = [];
  arrive = () => act(async () => landings.splice(0).forEach((land) => land()));
  Element.prototype.animate = vi.fn(() => {
    const finished = new Promise<void>((resolve) => landings.push(resolve));
    return { finished, cancel: vi.fn() } as unknown as Animation;
  });
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
  vi.stubGlobal("DOMMatrixReadOnly", class { m42 = 0; });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 100, 100, 50));
});
afterEach(() => {
  cleanup();
  withCart([]);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, "animate");
});

const Summary = cart_summary.render;
function openCart(style: "soft" | "chunky") {
  const props = { ...IRAQ_DRAFT_CART_SUMMARY_BASE, style, show_promo_input: true };
  return mountInStore(<Summary props={props} ctx={pageCtx("cart", "ar")} />).container;
}
const server = (answer: object) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(answer)));

async function typeCode(code: string) {
  const field = document.querySelector<HTMLInputElement>("#cart-promo-input");
  if (!field) throw new Error("The page has no code field");
  await act(async () => fireEvent.focus(field));
  await act(() => vi.dynamicImportSettled());
  fireEvent.change(field, { target: { value: code } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /طبّق|تطبيق/ })));
}
/** The bill as it reads, without the glyphs of icons. */
const reads = (view: HTMLElement) => view.textContent ?? "";
const onTicket = () => document.querySelector("[data-code-ticket] bdi")?.textContent;
const endHangsOn = () => document.querySelector("[data-ticket-end]") !== null;

describe.each(["soft", "chunky"] as const)("a code in the %s cart", (style) => {
  it("becomes a ticket, and the total waits until its end has landed in the bill", async () => {
    withCart([oud(2)]);
    server({ valid: true, discount: EID10 });
    const view = openCart(style);
    expect(reads(view)).toContain("المجموع50,000 د.ع");
    await typeCode("eid10");

    expect(onTicket()).toBe("EID10");
    expect(endHangsOn()).toBe(true);
    expect(document.querySelector("[data-ticket-end]")?.textContent).toContain("−10٪");
    expect(reads(view)).toContain("المجموع50,000 د.ع");
    // Its row is there already and says the amount to whoever cannot see it fall.
    expect(document.querySelector("[data-ticket-row]")?.textContent).toBe("خصم الكود−5,000 د.ع");

    await arrive();
    expect(endHangsOn()).toBe(false);
    expect(document.querySelector("[data-ticket-row]")).toBeNull();
    expect(reads(view)).toContain("خصم الكود−5,000 د.ع");
    expect(view.querySelector("[data-ticket-chip]")?.className).toContain("bk-ticket-lands");
  });

  it("simply counts where nothing may move", async () => {
    still = true;
    withCart([oud(2)]);
    server({ valid: true, discount: EID10 });
    const view = openCart(style);
    await typeCode("eid10");
    expect(endHangsOn()).toBe(false);
    expect(reads(view)).toContain("المجموع45,000 د.ع");
    expect(Element.prototype.animate).not.toHaveBeenCalled();
  });

  it("a basket that is too small keeps the end on; growing it tears the end off, and shrinking brings it back", async () => {
    withCart([oud(1)]);
    server({ valid: true, discount: { ...EID10, min_subtotal_iqd: 50_000 } });
    const view = openCart(style);
    await typeCode("eid10");
    expect(endHangsOn()).toBe(true);
    expect(reads(view)).toContain("يشتغل من 50,000 د.ع وفوق");
    expect(reads(view)).toContain("المجموع25,000 د.ع");
    expect(Element.prototype.animate).not.toHaveBeenCalled();

    act(() => withCartKept([oud(2)]));
    expect(reads(view)).toContain("المجموع25,000 د.ع");
    await arrive();
    expect(endHangsOn()).toBe(false);
    expect(reads(view)).toContain("خصم الكود−5,000 د.ع");

    act(() => withCartKept([oud(1)]));
    expect(endHangsOn()).toBe(true);
    expect(reads(view)).not.toContain("خصم الكود");
  });

  it("a code the cart remembers stands there torn, without a show", async () => {
    withCart([oud(2)]);
    useCart.getState().setCoupon(EID10);
    const view = openCart(style);
    expect(onTicket()).toBe("EID10");
    expect(endHangsOn()).toBe(false);
    expect(reads(view)).toContain("المجموع45,000 د.ع");

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "شيل EID10" })));
    expect(useCart.getState().coupon).toBeNull();
    expect(onTicket()).toBeUndefined();
    await arrive();
    expect(reads(view)).toContain("المجموع50,000 د.ع");
  });

  it("a wrong code stays in the field, with a word beside it", async () => {
    withCart([oud(2)]);
    server({ valid: false });
    openCart(style);
    await typeCode("nope");
    expect(screen.getByRole("alert").textContent).toBe("الكود مو صحيح");
    expect(document.querySelector<HTMLInputElement>("#cart-promo-input")?.value).toBe("nope");
    expect(onTicket()).toBeUndefined();
  });
});

/** The basket changes, the code in it stays. */
const withCartKept = (items: ReturnType<typeof oud>[]) => useCart.setState({ items });

it("without a code box a code is only a row of the bill", () => {
  withCart([oud(2)]);
  useCart.getState().setCoupon(EID10);
  const view = mountInStore(<Summary props={{ ...IRAQ_DRAFT_CART_SUMMARY_BASE, style: "soft" }} ctx={pageCtx("cart", "ar")} />).container;
  expect(view.querySelector("[data-code-ticket], [data-ticket-chip]")).toBeNull();
  expect(reads(view)).toContain("خصم الكودEID10−5,000 د.ع");
});

describe("what a ticket's end says", () => {
  const key = (reward: OfferRule["reward"], minSubtotalIqd: number | null = null) => ({
    coupon: null,
    key: {
      codeId: "c",
      code: "sara10",
      partnerName: null,
      group: null,
      left: null,
      rule: {
        id: "o",
        scope: { kind: "store" as const },
        condition: { minSubtotalIqd, minPieces: null, governorates: null },
        reward,
        isActive: true,
        startsAt: null,
        endsAt: null,
        combines: false,
      },
    },
  });

  it("the percent, the amount, or that the delivery is free", () => {
    expect(whatItGives({ coupon: EID10, key: null }, "en")).toBe("−10%");
    expect(whatItGives({ coupon: { ...EID10, kind: "fixed", value: 5_000 }, key: null }, "ar")).toBe("−5,000");
    expect(whatItGives(key({ kind: "percent", value: 15 }), "ar")).toBe("−15٪");
    expect(whatItGives(key({ kind: "order_amount", value: 3_000 }), "en")).toBe("−3,000");
    expect(whatItGives(key({ kind: "free_delivery" }), "ar")).toBe("مجاني");
    expect(whatItGives(key({ kind: "delivery_fee", value: 2_000 }), "ar")).toBe("2,000");
  });

  it("knows the basket a code needs", () => {
    expect(worksFrom({ coupon: { ...EID10, min_subtotal_iqd: 50_000 }, key: null })).toBe(50_000);
    expect(worksFrom(key({ kind: "free_delivery" }, 75_000))).toBe(75_000);
    expect(worksFrom({ coupon: EID10, key: null })).toBeNull();
  });
});
