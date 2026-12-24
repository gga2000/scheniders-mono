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

async function type(value: string) {
  const box = document.querySelector<HTMLInputElement>("input[name=q]")!;
  await act(async () => {
    box.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fetchList.mockReset().mockResolvedValue({ ok: true, json: async () => ({ entries }) });
  vi.stubGlobal("fetch", fetchList);
  document.body.innerHTML = "<main></main>";
  await act(async () =>
    createRoot(document.querySelector("main")!).render(
      <StoreBaseProvider base="/s/acme">
        <MenuDrawer
          open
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
});

describe("the menu's search box", () => {
  it("shows matching products in place of the menu, from one list", async () => {
    await type("ف");
    await type("في");
    expect(fetchList).toHaveBeenCalledTimes(1);
    const links = [...document.querySelectorAll("[data-live-results] a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(["/s/acme/products/a"]);
    expect(document.querySelector("[data-drawer-category]")).toBeNull();
    await type("");
    expect(document.querySelector("[data-drawer-category]")).not.toBeNull();
  });

  it("stays a plain search form when the list cannot be read, and asks again next time", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchList.mockResolvedValue({ ok: false, status: 500 });
    await type("في");
    expect(document.querySelector("[data-live-results]")).toBeNull();
    expect(document.querySelector("form")?.getAttribute("action")).toBe("/s/acme/search");
    const before = fetchList.mock.calls.length;
    await type("فيو");
    expect(fetchList.mock.calls.length).toBeGreaterThan(before);
    log.mockRestore();
  });
});
