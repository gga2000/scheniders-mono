// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Delete shop for good (Ali, 3 Dec 2026, option A): the dialog says what
 * goes, and the red button waits for a reason and the shop number typed in
 * full. A shop that moved real money also needs "I know. Delete it anyway".
 */

const send = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send, timedOut: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { DeleteShopDialog } = await import("./delete-shop-dialog");
const { toast } = await import("sonner");

const SHOP = "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f";
const MONEY = { paid_in_iqd: 0, fees_iqd: 0, wallet_iqd: 0, receipts_approved: 0, card_payments: 0 };
const preview = (extra: Record<string, unknown> = {}) => ({
  shop: { id: SHOP, number: 100166, name: "فخارة", slug: "fkhara", plan: "starter", status: "trial", created_at: null, owner_email: null, owner_phone: null },
  block: null,
  counts: { orders: 1, products: 2, customers: 1, team: 1, logins_go: 1, logins_stay: 0, files: 6 },
  money: MONEY,
  money_moved: false,
  ...extra,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function dialog() {
  return render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(DeleteShopDialog, { shopId: SHOP, shopName: "فخارة", open: true, onClose: () => {} }),
    ),
  );
}

const redButton = () => screen.getByRole("button", { name: /Delete for good/ });
const typeReason = (why: string) => fireEvent.change(screen.getByLabelText("Reason"), { target: { value: why } });
const typeNumber = (number: string) =>
  fireEvent.change(screen.getByLabelText("Type the shop number to confirm"), { target: { value: number } });

beforeEach(() => {
  send.mockReset();
  push.mockReset();
});
afterEach(cleanup);

describe("DeleteShopDialog", () => {
  it("says what goes, and waits for a reason and the full shop number", async () => {
    send.mockResolvedValueOnce(json(preview()));
    dialog();

    expect(await screen.findByText("This can't be undone.")).toBeTruthy();
    const goes = screen.getByText("What goes").parentElement?.textContent;
    expect(goes).toContain("1 order");
    expect(goes).toContain("2 products");
    expect(goes).toContain("6 files");
    expect(redButton()).toHaveProperty("disabled", true);

    typeReason("test shop");
    typeNumber("10016");
    expect(redButton()).toHaveProperty("disabled", true);
    typeNumber("100166");
    expect(redButton()).toHaveProperty("disabled", false);
    // No money moved, so no tick is asked for.
    expect(screen.queryByLabelText("I know. Delete it anyway.")).toBeNull();
  });

  it("asks for the extra tick on a shop that moved real money", async () => {
    send.mockResolvedValueOnce(json(preview({ money: { ...MONEY, paid_in_iqd: 50000, fees_iqd: 12345, wallet_iqd: 3000 }, money_moved: true })));
    dialog();

    expect(await screen.findByText("Past revenue and paying counts drop by this.")).toBeTruthy();
    expect(screen.getByText("50,000 IQD")).toBeTruthy();
    typeReason("owner asked");
    typeNumber("100166");
    expect(redButton()).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByLabelText("I know. Delete it anyway."));
    expect(redButton()).toHaveProperty("disabled", false);
  });

  it("sends the number, reason and tick, then goes to the shop list", async () => {
    send.mockResolvedValueOnce(json(preview()));
    send.mockResolvedValueOnce(
      json({
        repeat: false,
        shop_number: 100166,
        shop_name: "فخارة",
        counts: { orders: 1, products: 2, customers: 1, team: 1, logins_go: 1, logins_stay: 0, files: 6, logins_removed: 1, logins_kept: 0 },
        forced: false,
        files: { removed: 6, left: 0 },
      }),
    );
    dialog();
    await screen.findByText("This can't be undone.");
    typeReason("test shop");
    typeNumber("#100166");
    fireEvent.click(redButton());

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/merchants"));
    const [url, init] = send.mock.calls[1];
    expect(url).toBe(`/api/merchants/${SHOP}/delete`);
    expect(JSON.parse(init.body)).toEqual({ confirm_number: 100166, reason: "test shop", force: false });
    expect(toast.success).toHaveBeenCalledWith("Deleted فخارة #100166 for good.");
  });

  it("says a refusal in the dialog and stays", async () => {
    send.mockResolvedValueOnce(json(preview()));
    send.mockResolvedValueOnce(json({ error: "The shop number you typed is not this shop's. Nothing was deleted" }, 409));
    // The shop is read again after a refusal.
    send.mockResolvedValue(json({}));
    dialog();
    await screen.findByText("This can't be undone.");
    typeReason("test shop");
    typeNumber("100166");
    fireEvent.click(redButton());

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "The shop number you typed is not this shop's. Nothing was deleted");
    expect(push).not.toHaveBeenCalled();
  });
});
