// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocaleCode } from "@scheniders/shared";
import { OrderButton, useOrderButton } from "./order-button";
import type { PlacedOrder } from "./submit-order";

const placed = vi.fn<(order: PlacedOrder) => void>();
const post = vi.fn<typeof fetch>();
const answers = (status: number, body: object) => post.mockImplementation(async () => Response.json(body, { status }));

let host: HTMLDivElement;
let root: Root;

function Page({ body = { code: "x" }, refused, locale = "ar" }: { body?: object | null; refused?: (status: number, data: unknown) => string | null | undefined; locale?: LocaleCode }) {
  const { press, busy, trouble } = useOrderButton({ url: "/api/order", locale, order: async () => body, placed, refused });
  return (
    <form onSubmit={(e) => { e.preventDefault(); void press(); }}>
      <OrderButton label="اطلبها" busy={busy} trouble={trouble} whatsappHref="https://wa.me/964" locale={locale} />
    </form>
  );
}
const open = (page: React.ReactElement) => act(async () => root.render(page));
const button = () => host.querySelector("button")!;
const press = () => act(async () => button().click());
const said = () => host.querySelector("[role=alert]")?.textContent;
const chat = () => host.querySelector("a")?.textContent ?? null;

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", post);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("the button that orders", () => {
  it("sends the page's order once and stays busy while the thank-you page opens", async () => {
    answers(200, { orderNumber: "4261", total: 66_500 });
    await open(<Page />);
    await press();
    await press();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1]?.body).toBe('{"code":"x"}');
    expect(placed.mock.calls).toEqual([[{ orderNumber: "4261", total: 66_500 }]]);
    expect(button().disabled).toBe(true);
  });

  it("sends nothing while the page still shows what to fix", async () => {
    await open(<Page body={null} />);
    await press();
    expect(post).not.toHaveBeenCalled();
    expect(button().disabled).toBe(false);
    expect(said()).toBeUndefined();
  });

  it("asks again once when nobody answered, then sends the customer to the chat instead of calling it failed", async () => {
    post.mockRejectedValue(new TypeError("offline"));
    await open(<Page />);
    await press();
    expect(post).toHaveBeenCalledTimes(2);
    expect(said()).toContain("ما كدرنا نتأكد إذا طلبك وصلنا");
    expect(chat()).toContain("دز نفس الطلب على واتساب");
    expect(button().disabled).toBe(false);
  });

  it("offers no second way to order what the shop already has", async () => {
    answers(200, { duplicate: true });
    await open(<Page />);
    await press();
    expect(placed).not.toHaveBeenCalled();
    expect(said()).toBe("طلبك واصلنا، لا تطلبه مرة ثانية.");
    expect(chat()).toBeNull();
  });

  it("says the shop's own reason, and in English a line it can read", async () => {
    answers(422, { error: "المتجر مسكّر اليوم." });
    await open(<Page />);
    await press();
    expect(said()).toBe("المتجر مسكّر اليوم.");
    await open(<Page locale="en" />);
    await press();
    expect(said()).toBe("We couldn't complete your order. Try again.");
  });

  it("lets the page answer for itself, also with no line at all", async () => {
    answers(409, { stale: "changed" });
    const refused = vi.fn((_status: number, _data: unknown): string | null => "تغيّر شي بسلتك.");
    await open(<Page refused={refused} />);
    await press();
    expect(refused).toHaveBeenCalledWith(409, { stale: "changed" });
    expect([said(), chat()]).toEqual(["تغيّر شي بسلتك.", null]);
    refused.mockReturnValue(null);
    await press();
    expect(said()).toBeUndefined();
  });
});
