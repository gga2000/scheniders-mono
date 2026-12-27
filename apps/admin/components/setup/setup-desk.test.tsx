// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider } from "@/lib/console-lang";
import type { SetupFacts } from "@/lib/shop-setup";
import { SetupDesk, type SetupDeskProps } from "./setup-desk";

const facts: SetupFacts = {
  tenant_id: "11111111-1111-4111-8111-111111111111",
  name: "Rafidain", display_id: 100301, slug: "rafidain", owner_phone: "07700000001",
  products: 4, logo: true, delivery_prices: false, delivery_from_iqd: null, delivery_to_iqd: null, delivery_in_draft: false, store_order_at: null,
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

  it("starts with no price in the boxes, and saves only what was typed, in Arabic digits too", () => {
    const onSavePrices = vi.fn();
    desk({}, { onSavePrices });
    const [baghdad, others] = [screen.getByLabelText("Baghdad"), screen.getByLabelText("Everywhere else")] as HTMLInputElement[];
    expect([baghdad.value, others.value, baghdad.placeholder]).toEqual(["", "", "5,000"]);
    expect(head(/Type both prices first/)).toHaveProperty("disabled", true);
    fireEvent.change(baghdad, { target: { value: "٣٬٠٠٠" } });
    expect(head(/Type both prices first/)).toHaveProperty("disabled", true);
    fireEvent.change(others, { target: { value: "5000" } });
    fireEvent.click(head(/Save prices/));
    expect(onSavePrices).toHaveBeenCalledWith({ baghdad: 3000, others: 5000 });
  });

  it("refuses 5 for 5,000, but not while the price is still being typed", () => {
    desk();
    const box = screen.getByLabelText("Baghdad");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "5" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.blur(box);
    expect(within(screen.getByRole("alert")).getByText(/whole price, like 5,000/)).toBeTruthy();
    expect(head(/Type both prices first/)).toHaveProperty("disabled", true);
  });

  it("reads the saved prices back on the finished step", () => {
    const { redraw } = desk({ delivery_prices: true, delivery_from_iqd: 3000, delivery_to_iqd: 5000 });
    expect(screen.getByText("3,000 to 5,000 IQD")).toBeTruthy();
    redraw({ delivery_prices: true, delivery_from_iqd: 5000, delivery_to_iqd: 5000 });
    expect(screen.getByText("5,000 IQD")).toBeTruthy();
    redraw({ delivery_prices: true, delivery_from_iqd: 0, delivery_to_iqd: 0 });
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("rings the owner and starts the clock with one button, ends the call from the same place, and rings again when the line drops", () => {
    const onStep = vi.fn();
    const { redraw } = desk({ call: null }, { onStep });
    const start = screen.getByRole("link", { name: "Start the call" });
    expect(start.getAttribute("href")).toBe("tel:+9647700000001");
    start.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(start);
    expect(onStep).toHaveBeenCalledWith("start");
    redraw({});
    expect(screen.queryByRole("link", { name: "Start the call" })).toBeNull();
    expect(screen.getByRole("link", { name: "Call again" }).getAttribute("href")).toBe("tel:+9647700000001");
    fireEvent.click(head(/Finish the call/));
    expect(onStep).toHaveBeenLastCalledWith("finish");
    // No number: the call can still be logged.
    redraw({ call: null, owner_phone: null });
    expect(head(/Start the call/)).toBeTruthy();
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
