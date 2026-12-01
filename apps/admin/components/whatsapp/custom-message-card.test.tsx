// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CustomWaItem } from "@/lib/custom-whatsapp-queue";
import { CustomMessageCard } from "./custom-message-card";

/*
 * Security week (29 Nov), DB-R7: the refusal and the take-down shared one
 * reason, so a refusal typed while the message waited on Meta filled the
 * take-down form once Meta approved it. Each form keeps its own now, and the
 * take-down says its refund choice is final.
 */

const item = (status: CustomWaItem["status"]): CustomWaItem => ({
  id: "40000000-0000-4000-8000-0000000000a1",
  tenant_id: "20000000-0000-4000-8000-000000000001",
  purpose: "confirmation",
  body: "هلا من {store_name} هسه",
  template_name: "custom_confirmation_1001_1",
  status,
  category: status === "live" ? "utility" : null,
  price_iqd: 15000,
  reason: null,
  created_at: "2026-11-20T10:00:00Z",
  sent_to_meta_at: "2026-11-21T10:00:00Z",
  decided_at: status === "live" ? "2026-11-22T10:00:00Z" : null,
  refunded_at: null,
  tenant: { business_name: "متجر علي", display_id: 1001 },
});

const card = (status: CustomWaItem["status"], client: QueryClient, canRefundTakeDown = true) =>
  createElement(
    QueryClientProvider,
    { client },
    createElement(CustomMessageCard, { item: item(status), headerImageUrl: null, canReview: true, canRefundTakeDown }),
  );

afterEach(cleanup);

describe("CustomMessageCard reasons", () => {
  it("starts the take-down form empty after a refusal was typed", () => {
    const client = new QueryClient();
    const { rerender } = render(card("at_meta", client));
    fireEvent.click(screen.getByRole("button", { name: "Meta rejected it" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), { target: { value: "الرسالة بيها رابط" } });

    // Meta approved it meanwhile: the queue's next read shows it live.
    rerender(card("live", client));
    fireEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect((screen.getByRole("textbox", { name: "Reason" }) as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("button", { name: "Take down, no refund" }) as HTMLButtonElement).disabled).toBe(true);
  });

  // Round 4, N4: money back on a take-down is a super admin's choice only.
  it("offers the take-down refund only to a login that may top up wallets", () => {
    const { unmount } = render(card("live", new QueryClient()));
    fireEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(screen.getByRole("button", { name: /Take down, refund/ })).toBeTruthy();
    unmount();

    render(card("live", new QueryClient(), false));
    fireEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(screen.queryByRole("button", { name: /Take down, refund/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Take down, no refund" })).toBeTruthy();
    expect(screen.getByText(/Only a super admin can refund it/)).toBeTruthy();
  });

  it("says the refund choice is final", () => {
    render(card("live", new QueryClient()));
    fireEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(screen.getByText(/The refund choice is final/)).toBeTruthy();
  });
});
