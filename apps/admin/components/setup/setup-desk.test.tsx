// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider } from "@/lib/console-lang";
import type { SetupFacts } from "@/lib/shop-setup";
import { SetupDesk, type SetupDeskProps } from "./setup-desk";

const facts: SetupFacts = {
  tenant_id: "11111111-1111-4111-8111-111111111111",
  name: "Rafidain", display_id: 100301, slug: "rafidain", owner_phone: "07700000001",
  products: 4, logo: true, delivery_prices: false, delivery_in_draft: false, store_order_at: null,
  call: { id: "22222222-2222-4222-8222-222222222222", started_at: new Date().toISOString(), link_sent_at: null, admin_name: "Noor" },
  last_finished_at: null, link_sent_at: null,
};

function desk(over: Partial<SetupFacts> = {}, props: Partial<SetupDeskProps> = {}) {
  const view = (next: Partial<SetupFacts>) => (
    <SetupDesk facts={{ ...facts, ...next }} linkMessage="هلا" onStep={() => undefined} onSavePrices={() => undefined} saving={null} {...props} />
  );
  const drawn = render(view(over));
  return { redraw: (next: Partial<SetupFacts>) => drawn.rerender(view(next)) };
}
beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(cleanup);
const head = (name: RegExp) => screen.getByRole("button", { name });

describe("the set-up desk", () => {
  it("opens the step the call is on, and moves on by itself when the shop has it", () => {
    const { redraw } = desk();
    expect(head(/delivery prices/).getAttribute("aria-expanded")).toBe("true");
    expect(head(/test order/).getAttribute("aria-expanded")).toBe("false");
    redraw({ delivery_prices: true });
    expect(screen.queryByRole("button", { name: /delivery prices/ })).toBeNull();
    expect(head(/test order/).getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps a step opened by hand until it is done", () => {
    const { redraw } = desk();
    fireEvent.click(head(/store link/));
    expect(head(/store link/).getAttribute("aria-expanded")).toBe("true");
    redraw({ products: 5 });
    expect(head(/store link/).getAttribute("aria-expanded")).toBe("true");
    redraw({ products: 5, link_sent_at: new Date().toISOString() });
    expect(head(/delivery prices/).getAttribute("aria-expanded")).toBe("true");
  });

  it("asks for a publish, not for prices, when the owner's prices wait in the store editor", () => {
    desk({ delivery_in_draft: true });
    expect(screen.getByText("Not published yet")).toBeTruthy();
    expect(screen.getByText(/did not publish them/)).toBeTruthy();
    expect(screen.queryByLabelText(/Baghdad/)).toBeNull();
  });

  it("reads prices in Arabic digits, and refuses 5 for 5,000", () => {
    const onSavePrices = vi.fn();
    desk({}, { onSavePrices });
    fireEvent.change(screen.getByLabelText(/Baghdad/), { target: { value: "٣٬٠٠٠" } });
    fireEvent.click(head(/Save prices/));
    expect(onSavePrices).toHaveBeenCalledWith({ baghdad: 3000, others: 5000 });
    fireEvent.change(screen.getByLabelText(/Baghdad/), { target: { value: "5" } });
    expect(within(screen.getByRole("alert")).getByText(/whole price, like 5,000/)).toBeTruthy();
    expect((head(/Save prices/) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says in the owner's language what is left at the end of the call", () => {
    render(
      <ConsoleLangProvider lang="ar">
        <SetupDesk facts={facts} linkMessage="هلا" onStep={() => undefined} onSavePrices={() => undefined} saving={null} />
      </ConsoleLangProvider>,
    );
    expect(screen.getByText(/باقي 3 خطوات/)).toBeTruthy();
    expect(screen.getByText("4 منتجات")).toBeTruthy();
  });
});
