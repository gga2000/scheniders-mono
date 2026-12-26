// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupSummary } from "@scheniders/shared/group-basket";
import { useCart } from "../helpers/cart-store";
import { writeCustomerMemory } from "../helpers/customer-memory";
import { StoreBaseProvider } from "../helpers/store-context";
import { useVariantStore } from "../helpers/variant-store";
import type { Product } from "../types";
import { GroupPart, StartTogether } from "./cart-cards";
import { GroupLayer, type GroupLayerProps } from "./layer";
import { useGroupStore } from "./store";

const T = "11111111-1111-4111-8111-111111111111";
const group: GroupSummary = { code: "sczc9qm4vw", owner: "علي", names: ["علي", "نور"], pieces: 2, version: 4 };
const ENVOY: Product = { id: "p1", name: "Envoy", display_name: "انفوي بلو", price: 30_000, stock_quantity: 3, reserved_quantity: 1, is_archived: false };
const SIZED: Product = { ...ENVOY, variants: [{ id: "v50", product_id: "p1", name: "50ml", price: 25_000, stock_quantity: 5 }] };

const asks = vi.fn<(body: { action: string; name?: string }) => Response>();
const assign = vi.fn();
const layer = (over: Partial<GroupLayerProps> = {}) =>
  render(
    <StoreBaseProvider base="/s/shop">
      <GroupLayer served={{ state: "open", group }} tenantId={T} locale="ar" bar="add" product={ENVOY} {...over} />
    </StoreBaseProvider>,
  );
const inCart = () => useCart.getState().items.map((i) => [i.product_id, i.variant_id, i.price, i.quantity]);
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  localStorage.clear();
  useCart.setState({ items: [] });
  useGroupStore.setState({ record: null, over: null });
  useVariantStore.setState({ selected: {}, pickers: {} });
  asks.mockImplementation(() => Response.json({ group }));
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => asks(JSON.parse(String(init.body))));
  vi.stubGlobal("location", { ...window.location, assign });
});
afterEach(cleanup);

describe("the bar on the store's pages", () => {
  it("is not there for a shopper who is in no basket, nor where a page has its own last step", () => {
    expect(layer({ served: null }).container.innerHTML).toBe("");
    expect(layer({ bar: null }).container.innerHTML).toBe("");
  });

  it("says whose basket it is and leads to it, and counts a piece the moment it is added", async () => {
    layer();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/s/shop/g/sczc9qm4vw");
    expect(screen.getByRole("link").textContent).toContain("سلة عليبيها قطعتين، شوفها");
    await press("ضيفها للسلة");
    expect(inCart()).toEqual([["p1", null, 30_000, 1]]);
    expect(screen.getByRole("link").textContent).toContain("بيها 3 قطع، شوفها");
    expect(screen.getByRole("status").textContent).toBe("انضافت");
  });

  it("adds no more than there are, and says when there are none", async () => {
    vi.useFakeTimers();
    layer();
    await press("ضيفها للسلة");
    await press("ضيفها للسلة");
    await press("ضيفها للسلة");
    expect(inCart()).toEqual([["p1", null, 30_000, 2]]);
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(screen.getByRole("button", { name: "ماكو بعد" })).toHaveProperty("disabled", true);
    vi.useRealTimers();
    cleanup();
    layer({ product: { ...ENVOY, stock_quantity: 1 } });
    expect(screen.getByRole("button", { name: "خلصت" })).toHaveProperty("disabled", true);
  });

  it("asks for a size before it adds anything", async () => {
    layer({ product: SIZED });
    await press("ضيفها للسلة");
    expect(inCart()).toEqual([]);
    act(() => useVariantStore.getState().select("p1", "v50"));
    await press("ضيفها للسلة");
    expect(inCart()).toEqual([["p1", "v50", 25_000, 1]]);
  });

  it("opens a box the shopper fills themselves instead of adding it empty", () => {
    layer({ product: { ...ENVOY, box_slots: 3, box_category_id: "c1" } });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("only leads to the basket on a page without a product", () => {
    layer({ bar: "link", product: undefined });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link").textContent).toContain("بيها قطعتين");
  });

  it("says once that the basket was ordered, or that its time is over", async () => {
    layer({ served: null });
    act(() => useGroupStore.setState({ over: { group, why: "ordered" } }));
    expect(screen.getByRole("status").textContent).toBe("انطلبت سلة عليشوف منو أخذ شنو");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/s/shop/g/sczc9qm4vw");
    act(() => useGroupStore.setState({ over: { group, why: "ended" } }));
    expect(screen.getByRole("status").textContent).toBe("خلص وقت سلة عليقطعك بقت بسلتك.");
    await press("إغلاق");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("the cart of somebody who wants to order together", () => {
  const start = () =>
    render(
      <StoreBaseProvider base="/s/shop">
        <StartTogether tenantId={T} locale="ar" framed={false} />
      </StoreBaseProvider>,
    );
  beforeEach(() => useCart.getState().addItem({ product_id: "p1", variant_id: null, name: "انفوي بلو", variant_name: null, price: 30_000, quantity: 2, image_url: null }));

  it("asks for a name only when it is needed, and opens the basket's page", async () => {
    start();
    expect(screen.queryByRole("textbox")).toBeNull();
    await press("سوّيها سلة وحدة");
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    expect(screen.queryByRole("alert")).toBeNull();
    await press("سوّيها سلة وحدة");
    expect(screen.getByRole("alert").textContent).toBe("اكتب اسمك");
    expect(asks).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "علي" } });
    await press("سوّيها سلة وحدة");
    expect(asks.mock.calls[0][0]).toMatchObject({ action: "start", tenant_id: T, name: "علي", items: [{ product_id: "p1", variant_id: null, quantity: 2 }] });
    expect(assign.mock.calls).toEqual([["/s/shop/g/sczc9qm4vw"]]);
  });

  it("takes one tap on a phone that ordered here before", async () => {
    writeCustomerMemory(T, { customer_name: "علي حسن", phone: "07701234567", governorate_code: "BG", address_details: "زيونة" });
    start();
    await press("سوّيها سلة وحدة");
    expect(asks.mock.calls[0][0].name).toBe("علي حسن");
    expect(assign).toHaveBeenCalledOnce();
  });

  it("asks for a name when what the phone remembers is none, and keeps the cart when the line drops", async () => {
    writeCustomerMemory(T, { customer_name: "❤️❤️", phone: "07701234567", governorate_code: "BG", address_details: "زيونة" });
    asks.mockImplementationOnce(() => Response.json({}, { status: 400 }));
    start();
    await press("سوّيها سلة وحدة");
    expect(screen.getByRole("textbox")).toHaveProperty("value", "❤️❤️");
    expect(screen.getByRole("alert").textContent).toBe("اكتب اسمك");
    asks.mockImplementationOnce(() => {
      throw new TypeError("offline");
    });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "علي" } });
    await press("سوّيها سلة وحدة");
    expect(screen.getByRole("alert").textContent).toBe("ما كدرنا نسويها. جرّب مرة ثانية.");
    expect(inCart()).toHaveLength(1);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("the cart of somebody in a basket", () => {
  const part = () => {
    useGroupStore.setState({ record: { tenantId: T, group, sent: [], at: 0, aside: [] } });
    return render(<GroupPart group={group} tenantId={T} locale="ar" framed={false} />);
  };

  it("tells an empty cart what goes into it, and a full one that it is their part", () => {
    part();
    expect(screen.getByRole("heading").textContent).toBe("إنت بسلة علي");
    act(() => useCart.getState().addItem({ product_id: "p1", variant_id: null, name: "انفوي بلو", variant_name: null, price: 30_000, quantity: 1, image_url: null }));
    expect(screen.getByRole("heading").textContent).toBe("هاي قطعك من سلة علي");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/g/sczc9qm4vw");
  });

  it("lets them order on their own only once the store took them out", async () => {
    part();
    asks.mockImplementationOnce(() => Response.json({}, { status: 503 }));
    await press("أطلب وحدي");
    expect(screen.getByRole("alert").textContent).toBe("ما كدرنا نسويها. جرّب مرة ثانية.");
    expect(useGroupStore.getState().record).not.toBeNull();
    asks.mockImplementationOnce(() => new Response(null, { status: 204 }));
    await press("أطلب وحدي");
    expect(useGroupStore.getState().record).toBeNull();
  });
});
