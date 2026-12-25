// @vitest-environment jsdom
// On a phone the list of shops stands over the open shop: it is folded to its
// heading, and folds again once a shop is picked.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider } from "@/lib/console-lang";
import type { SetupQueueRow } from "@/lib/shop-setup";
import { SetupQueue } from "./setup-queue";

const NOW = new Date("2026-12-24T12:00:00Z");
const row = (n: number, name: string, left: SetupQueueRow["left"]): SetupQueueRow => ({
  left,
  track: {
    tenant_id: `00000000-0000-4000-8000-00000000000${n}`,
    display_id: 100300 + n,
    name,
    slug: `shop-${n}`,
    created_at: "2026-12-24T10:00:00Z",
    trial_ends_at: "2026-12-31T10:00:00Z",
    owner_phone: "07700000001",
    setup_call_by: null,
    plan_price_iqd: 25_000,
    steps: [],
    check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false },
    orders: 0,
    delivered: 0,
    lock_reason: null,
    exit_reason: null,
  },
});
const ROWS = [row(1, "Rafidain", ["products", "logo"]), row(2, "Dijla Watches", ["products"]), row(3, "Basra Kids", ["store_link"])];

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(cleanup);

function show(onPick = vi.fn()) {
  render(
    <ConsoleLangProvider lang="en">
      <SetupQueue rows={ROWS} now={NOW} picked={ROWS[0].track.tenant_id} onPick={onPick} />
    </ConsoleLangProvider>,
  );
  return onPick;
}
const fold = () => screen.getByRole("button", { name: /Shops to set up/ });

describe("the shops to set up", () => {
  it("counts the rows under it, the open shop's too", () => {
    show();
    expect(fold().textContent).toBe("Shops to set up3");
  });

  it("opens from its heading on a phone, and folds again once a shop is picked", () => {
    const onPick = show();
    expect(fold().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(fold());
    expect(fold().getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Dijla Watches/ }));
    expect(onPick).toHaveBeenCalledWith(ROWS[1].track.tenant_id);
    expect(fold().getAttribute("aria-expanded")).toBe("false");
  });

  it("says who is on the phone with a shop, in place of how old the shop is", () => {
    const calling = { ...ROWS[1], track: { ...ROWS[1].track, setup_call_by: "Karrar" } };
    for (const [lang, says, age] of [["en", "On call: Karrar", "2 h ago"], ["ar", "على الخط: Karrar", "قبل ساعتين"]] as const) {
      render(
        <ConsoleLangProvider lang={lang}>
          <SetupQueue rows={[ROWS[0], calling]} now={NOW} picked={null} onPick={vi.fn()} />
        </ConsoleLangProvider>,
      );
      expect(screen.getByRole("button", { name: /Rafidain/ }).textContent).toContain(age);
      const busy = screen.getByRole("button", { name: /Dijla Watches/ }).textContent;
      expect(busy).toContain(says);
      expect(busy).not.toContain(age);
      cleanup();
    }
  });

  it("marks the open shop, and says in words what each shop has of the desk's five steps", () => {
    show();
    const open = screen.getByRole("button", { name: /Rafidain/ });
    expect(open.getAttribute("aria-current")).toBe("true");
    const marks = (name: RegExp) => [...screen.getByRole("button", { name }).querySelectorAll("[title] > .sr-only")].map((el) => el.textContent);
    expect(marks(/Rafidain/)).toEqual(["No products yet", "No logo yet", "Has delivery prices", "Got an order from its store", "Store link sent"]);
    expect(marks(/Basra Kids/)).toEqual(["Has products", "Has a logo", "Has delivery prices", "Got an order from its store", "Store link not sent yet"]);
  });
});
