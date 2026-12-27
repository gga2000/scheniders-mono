// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useGroupStore } from "@scheniders/sections/group-basket/store";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { StoreBaseProvider } from "@scheniders/sections/helpers/store-context";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { GroupJoin } from "./group-join";

const T = "11111111-1111-4111-8111-111111111111";
const CODE = "sczc9qm4vw";
const PIECE = { product_id: "p1", variant_id: null, name: "انفوي بلو", variant_name: null, price: 29_750, quantity: 1, image_url: null };
const group = { code: CODE, owner: "علي", names: ["علي", "زينب"], pieces: 1, version: 2 };

const joins = vi.fn<(body: object) => Response>();
const assign = vi.fn();
let host: HTMLDivElement;
let root: Root;

const open = (over: Partial<Parameters<typeof GroupJoin>[0]> = {}) =>
  act(async () =>
    root.render(
      <StoreBaseProvider base="/s/shop">
        <GroupJoin tenantId={T} code={CODE} title="سلة علي" names={["علي"]} inside={null} locale="ar" {...over}>
          <p>منو أخذ شنو</p>
        </GroupJoin>
      </StoreBaseProvider>,
    ),
  );
const field = () => host.querySelector<HTMLInputElement>("[name=name]");
const press = () => act(async () => host.querySelector<HTMLButtonElement>("button[type=submit]")!.click());

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  localStorage.clear();
  useCart.setState({ items: [] });
  useGroupStore.setState({ record: null, over: null });
  joins.mockImplementation(() => Response.json({ group }));
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => joins(JSON.parse(String(init.body))));
  vi.stubGlobal("location", { ...window.location, assign });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("coming into somebody's basket by its link", () => {
  it("knows the first name of a shopper who ordered here, and opens the store with an empty part", async () => {
    writeCustomerMemory(T, { customer_name: "زينب علي حسن", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة" });
    useCart.setState({ items: [PIECE] });
    await open();
    expect(field()?.value).toBe("زينب");
    // Their own cart is not lost: it waits till this basket is done.
    expect(host.textContent).toContain("القطع اللي بسلتك هسه تبقى محفوظة، ترجعلك بعدين.");
    await press();
    expect(joins.mock.calls).toEqual([[{ action: "join", tenant_id: T, code: CODE, name: "زينب" }]]);
    expect(assign.mock.calls).toEqual([["/s/shop"]]);
    expect(useCart.getState().items).toEqual([]);
    expect(useGroupStore.getState().record).toMatchObject({ tenantId: T, group, aside: [PIECE] });
  });

  it("asks for a name before it asks the store", async () => {
    await open();
    await press();
    expect(joins).not.toHaveBeenCalled();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("اكتب اسمك");
    expect(document.activeElement).toBe(field());
  });

  it("says that a phone leaves the basket it is in", async () => {
    await open({ inside: "سلة نور" });
    expect(host.textContent).toContain("إنت هسه بسلة نور. من تضيف هنا تطلع منها، وقطعك تبقى محفوظة.");
  });

  it("keeps the name when the line drops, and takes the next tap", async () => {
    joins.mockImplementationOnce(() => {
      throw new TypeError("offline");
    });
    writeCustomerMemory(T, { customer_name: "نور", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة" });
    await open();
    await press();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("ما كدرنا نسويها. جرّب مرة ثانية.");
    expect(field()?.value).toBe("نور");
    await press();
    expect(assign).toHaveBeenCalledOnce();
  });

  it("says that it is full when somebody took the last place meanwhile", async () => {
    writeCustomerMemory(T, { customer_name: "نور", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة" });
    joins.mockImplementation(() => Response.json({ full: true }, { status: 422 }));
    await open();
    await press();
    expect(host.textContent).toContain("السلة امتلت، بيها 12 شخص. خلي واحد منهم يضيفلك.");
    expect(host.textContent).toContain("منو أخذ شنو");
    expect(field()).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("opens the page again when it was ordered meanwhile, and leaves this phone's cart alone", async () => {
    writeCustomerMemory(T, { customer_name: "نور", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة" });
    useCart.setState({ items: [PIECE] });
    joins.mockImplementation(() => Response.json({ closed: "ordered" }, { status: 409 }));
    await open();
    await press();
    expect(refresh).toHaveBeenCalledOnce();
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(useCart.getState().items).toEqual([PIECE]);
    expect(assign).not.toHaveBeenCalled();
  });
});
