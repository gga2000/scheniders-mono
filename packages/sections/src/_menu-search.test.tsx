// @vitest-environment jsdom
// The menu's search box shows products while the shopper types. The list is
// asked for once; without it the box stays the plain search form.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchEntries } from "./helpers/live-search";
import { StoreBaseProvider } from "./helpers/store-context";
import { MenuDrawer } from "./site_header.drawer";
import type { Product } from "./types";

const product = (id: string, name: string): Product => ({
  id,
  name,
  price: 36_750,
  stock_quantity: 3,
  reserved_quantity: 0,
  is_archived: false,
});
const entries = searchEntries([product("a", "خير فيوجن"), product("b", "عطر الورد")], "ar");
const fetchList = vi.fn();
const onClose = vi.fn();
let draw: (open: boolean) => Promise<void>;

async function type(value: string) {
  const box = document.querySelector<HTMLInputElement>("input[name=q]")!;
  await act(async () => {
    box.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fetchList.mockReset().mockResolvedValue({ ok: true, json: async () => ({ entries }) });
  vi.stubGlobal("fetch", fetchList);
  document.body.innerHTML = "<main></main>";
  const root = createRoot(document.querySelector("main")!);
  draw = (open) =>
    act(async () =>
      root.render(
        <StoreBaseProvider base="/s/acme">
          <MenuDrawer
            open={open}
            id="menu"
            sheetRef={{ current: null }}
            onClose={onClose}
            locale="ar"
            categories={[{ id: "c", href: "/categories/c", label: "عطور رجالية", count: 5, image: null }]}
            navLinks={[]}
            enabledLocales={["ar"]}
            whatsappHref={null}
            showSearch
          />
        </StoreBaseProvider>,
      ),
    );
  await draw(true);
});

const results = () => document.querySelector("[data-live-results]")?.getAttribute("data-live-results");
const productLinks = () => [...document.querySelectorAll("[data-live-results] a")].map((a) => a.getAttribute("href"));

describe("the menu's search box", () => {
  it("shows matching products in place of the menu, from one list", async () => {
    await type("ف");
    await type("في");
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(fetchList).toHaveBeenCalledWith("/api/search?lang=ar");
    expect(productLinks()).toEqual(["/s/acme/products/a"]);
    expect(document.querySelector("[data-live-results] [role=status]")?.textContent).toBe("نتيجة وحدة");
    expect(document.querySelector("[data-drawer-category]")).toBeNull();
    await type("");
    expect(document.querySelector("[data-drawer-category]")).not.toBeNull();
  });

  it("holds the rows' place from the first letter until the list is here", async () => {
    let answer: (value: unknown) => void = () => {};
    fetchList.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await type("في");
    expect(results()).toBe("waiting");
    expect(document.querySelector("[data-drawer-category]")).toBeNull();
    await act(async () => answer({ ok: true, json: async () => ({ entries }) }));
    expect(productLinks()).toEqual(["/s/acme/products/a"]);
  });

  it.each([
    ["the server refuses", { ok: false, status: 500 }],
    ["the answer holds no list", { ok: true, json: async () => ({}) }],
  ])("searches by its button when %s, and asks again on the next visit to the box", async (_name, answer) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchList.mockResolvedValue(answer);
    await type("في");
    await type("فيو");
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(results()).toBeUndefined();
    expect(document.querySelector("form")?.getAttribute("action")).toBe("/s/acme/search");
    expect(document.querySelector("form button[type=submit]")?.textContent).toBe("دوّر على «فيو»");
    expect(document.querySelector("[data-drawer-category]")).not.toBeNull();

    fetchList.mockResolvedValue({ ok: true, json: async () => ({ entries }) });
    await act(async () => document.querySelector<HTMLInputElement>("input[name=q]")!.blur());
    await type("فيوج");
    expect(productLinks()).toEqual(["/s/acme/products/a"]);
    expect(document.querySelector("form button[type=submit]")).toBeNull();
    log.mockRestore();
  });

  it("keeps the tapped product drawn, out of sight, and opens again with an empty box", async () => {
    await type("في");
    const tapped = document.querySelector("[data-live-results] a")!;
    await draw(false);
    // Its progress bar shows until the product's page is here (StoreLink).
    expect(tapped.isConnected).toBe(true);
    expect(document.querySelector("[data-menu-drawer]")?.classList.contains("hidden")).toBe(true);

    await draw(true);
    expect(document.querySelector("[data-menu-drawer]")?.classList.contains("hidden")).toBe(false);
    expect(document.querySelector<HTMLInputElement>("input[name=q]")?.value).toBe("");
    expect(document.querySelector("[data-drawer-category]")).not.toBeNull();
    await type("الورد");
    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it("puts the phone's keyboard away when the results are dragged", async () => {
    await type("في");
    const box = document.querySelector<HTMLInputElement>("input[name=q]")!;
    expect(document.activeElement).toBe(box);
    await act(async () => {
      document.querySelector("[data-live-results] a")!.dispatchEvent(new Event("touchmove", { bubbles: true }));
    });
    expect(document.activeElement).not.toBe(box);
  });
});
