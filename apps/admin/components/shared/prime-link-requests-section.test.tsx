// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { hasPermission } from "@/lib/admin-permissions";
import type { AdminRole } from "@/types/admin";

/*
 * F-01: the queue names the other shops on a request's Prime account. Only a
 * super admin is offered Approve for an account another shop holds, and an
 * approval the shop did not prove with its code asks for a written reason.
 * D-01: an account whose codes are locked by wrong tries says so, names the
 * shops that typed them, and is for a super admin only.
 */

const state = vi.hoisted(() => ({ role: "super_admin" as AdminRole }));
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => (action: Parameters<typeof hasPermission>[1]) => hasPermission(state.role, action) }));
const sendStep = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({}));
vi.mock("@/lib/send-json", () => ({ sendStep: (...args: unknown[]) => sendStep(...args) }));

const { PrimeLinkRequestsSection } = await import("./prime-link-requests-section");

const base = {
  id: "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f",
  tenant_id: "t-a",
  prime_phone: "07701234567",
  created_at: "2026-11-29T10:00:00Z",
  outcome: "shared_account" as const,
  prime_login_id: "07701234567",
  prime_name: "Sara",
  prime_shop_id: 5510,
  prime_shops: [{ id: 5510, name: "Main" }],
  kind: "existing" as const,
  code_verified_login: null,
  holders: [{ tenant_id: "t-b", business_name: "متجر نور", slug: "noor", how: "linked" as const }],
  tenants: { business_name: "متجر سارة", slug: "sara" },
};

const show = (req: typeof base | Record<string, unknown>) =>
  render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(PrimeLinkRequestsSection, { requests: [{ ...base, ...req }] as Parameters<typeof PrimeLinkRequestsSection>[0]["requests"] }),
    ),
  );

beforeEach(() => {
  state.role = "super_admin";
  sendStep.mockClear();
});
afterEach(cleanup);

describe("PrimeLinkRequestsSection", () => {
  it("names the shop already on the account", () => {
    show(base);
    expect(screen.getByTestId("prime-link-holders").textContent).toContain("متجر نور (linked)");
  });

  it("support staff are not offered Approve for an account another shop holds", () => {
    state.role = "support_staff";
    show(base);
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(screen.getByText(/Only a super admin can link a second shop/)).toBeTruthy();
  });

  it("a super admin approves sharing only with a reason, which is sent", async () => {
    show(base);
    const button = screen.getByRole("button", { name: /Approve/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Why approve"), { target: { value: "Same owner, checked with Ali" } });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() =>
      expect(sendStep).toHaveBeenCalledWith(
        `/api/prime-link-requests/${base.id}`,
        { reason: "Same owner, checked with Ali" },
        "POST",
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it("support staff cannot link without the code an account the shop can still prove", () => {
    state.role = "support_staff";
    show({ outcome: "needs_code", holders: [] });
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(screen.getByText(/Only a super admin can link it without the code/)).toBeTruthy();
  });

  it("support staff link an account no code can reach, with a reason", () => {
    state.role = "support_staff";
    show({ outcome: "needs_review", holders: [] });
    const button = screen.getByRole("button", { name: /Approve/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Why approve"), { target: { value: "Called Prime: it is this shop's" } });
    expect(button.disabled).toBe(false);
  });

  it("a proof of another account is no proof, by the server's key", () => {
    state.role = "support_staff";
    show({ outcome: "choose_shop", code_verified_login: "07801234567", holders: [] });
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(screen.getByText("The shop has not proved this account with a code.")).toBeTruthy();
  });

  it("the same account written another way is the proved one", () => {
    state.role = "support_staff";
    show({ outcome: "choose_shop", code_verified_login: "+964 770 123 4567", holders: [] });
    expect(screen.getByText("The shop proved this account with the WhatsApp code.")).toBeTruthy();
    expect(screen.queryByLabelText("Why approve")).toBeNull();
  });

  const LOCKED = {
    holders: [],
    code_locked: true,
    wrong_tries: [
      { tenant_id: "t-w", business_name: "W", slug: "w", wrong: 8 },
      { tenant_id: "t-a", business_name: null, slug: "sara", wrong: 2 },
    ],
  };

  it("a locked account says someone typed wrong codes 10 times, who typed them, and to phone the number first", () => {
    show({ ...LOCKED, outcome: "code_locked" });
    expect(screen.getByText(/typed wrong WhatsApp codes for this Prime account 10 times/)).toBeTruthy();
    expect(screen.getByText(/phone the number on the Prime account before linking/)).toBeTruthy();
    expect(screen.getByTestId("prime-link-wrong-tries").textContent).toBe("10 wrong codes in the last day, typed by W (8), sara (2).");
    expect(screen.queryByText(/No WhatsApp code can reach this account/)).toBeNull();
  });

  it("support staff are not offered Approve for a locked account, even one marked needs_review", () => {
    state.role = "support_staff";
    show({ ...LOCKED, outcome: "needs_review" });
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(screen.getByText(/Only a super admin can link it, after phoning the number on the Prime account/)).toBeTruthy();
    expect(screen.getByTestId("prime-link-wrong-tries")).toBeTruthy();
  });

  it("a super admin links a locked account only with a reason", () => {
    show({ ...LOCKED, outcome: "code_locked" });
    const button = screen.getByRole("button", { name: /Approve/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByPlaceholderText(/Who answered on the Prime account's number/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Why approve"), { target: { value: "Phoned the owner, confirmed" } });
    expect(button.disabled).toBe(false);
  });

  it("an account the shop proved, that nobody else holds, needs no reason", () => {
    state.role = "support_staff";
    show({ outcome: "choose_shop", code_verified_login: "07701234567", holders: [{ tenant_id: "t-c", business_name: null, slug: "c", how: "asked" }] });
    expect(screen.queryByLabelText("Why approve")).toBeNull();
    expect((screen.getByRole("button", { name: /Approve/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});
