// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { moneyFaults, type MoneyIssue } from "@/lib/money-check";
import { BillingCheckAlert, type BillingCheck } from "./billing-check-alert";

/*
 * Round 21 (UX new 6): the bell said "Month ended, not renewed: <names>",
 * while the shop page's "Not renewed" means renewal is off, a month left
 * unrenewed on purpose. And staff had to search for each name.
 */

const row = (n: number, name: string | null = `Shop ${n}`) => ({
  tenant_id: `0000000${n}-7f3e-4c1a-9d2e-1a2b3c4d5e6f`,
  business_name: name,
  due: "2026-11-17T03:21:00Z",
});

afterEach(cleanup);

describe("the bell's renewal job row", () => {
  it("names the job, not a stopped renewal, and links each shop to its page", () => {
    const onOpen = vi.fn();
    const check: BillingCheck = { trialsNotBilled: [row(1)], renewalsMissed: [row(2), row(3, null)], moneyIssues: [] };
    render(createElement(BillingCheckAlert, { check, onOpen }));

    const box = screen.getByTestId("billing-check-alert");
    expect(box.textContent).toBe(
      "The daily renewal job missed shopsTrials it did not reach: Shop 1Months it did not reach: Shop 2, 00000003",
    );
    expect(box.textContent).not.toMatch(/not renewed/i);
    expect(screen.getByRole("link", { name: "Shop 2" }).getAttribute("href")).toBe(`/merchants/${row(2).tenant_id}`);
    expect(screen.getByRole("link", { name: "00000003" }).getAttribute("href")).toBe(`/merchants/${row(3).tenant_id}`);

    fireEvent.click(screen.getByRole("link", { name: "Shop 1" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("links three shops and counts the rest", () => {
    const check: BillingCheck = { trialsNotBilled: [], renewalsMissed: [row(1), row(2), row(3), row(4), row(5)], moneyIssues: [] };
    render(createElement(BillingCheckAlert, { check }));

    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.getByText(/Months it did not reach:/).textContent).toBe("Months it did not reach: Shop 1, Shop 2, Shop 3 +2");
  });
});

/*
 * Fee audit round 1 (F-02): a fee, month, wallet or payment that does not
 * match the rules reached no one. The same red row now names each kind, how
 * many, and the shops, each opening its page.
 */
describe("the bell's money check lines", () => {
  const issue = (n: number, kind: MoneyIssue["kind"], ref: string): MoneyIssue => ({
    kind,
    tenant_id: row(n).tenant_id,
    display_id: 100000 + n,
    business_name: `Shop ${n}`,
    ref,
    expected_iqd: 55,
    found_iqd: 0,
    at: "2026-11-29T10:00:00+00:00",
  });

  it("names each kind with its count and each shop once, without the renewal words", () => {
    const check: BillingCheck = {
      trialsNotBilled: [],
      renewalsMissed: [],
      moneyIssues: [
        issue(1, "wallet_sum", "w1"),
        issue(2, "fee_missing", "4261102017"),
        issue(2, "fee_missing", "4261102018"),
        issue(3, "fee_missing", "4261102019"),
      ],
    };
    render(createElement(BillingCheckAlert, { check }));

    expect(screen.getByTestId("billing-check-alert").textContent).toBe(
      "The money check found a mismatchDelivered orders with no fee (3): Shop 2, Shop 3Wallets that do not add up (1): Shop 1",
    );
    expect(screen.getByRole("link", { name: "Shop 1" }).getAttribute("href")).toBe(`/merchants/${row(1).tenant_id}`);
    expect(moneyFaults(check.moneyIssues)).toHaveLength(4);
  });

  it("leaves a converted lead's free month out of the alarm: the rules give it today", () => {
    const check: BillingCheck = { trialsNotBilled: [], renewalsMissed: [], moneyIssues: [issue(1, "month_from_lead", "sub-1")] };
    expect(moneyFaults(check.moneyIssues)).toEqual([]);
    render(createElement(BillingCheckAlert, { check }));
    expect(screen.getByTestId("billing-check-alert").textContent).toBe("");
  });

  it("shows the renewal lines and the money lines together", () => {
    const check: BillingCheck = { trialsNotBilled: [], renewalsMissed: [row(1)], moneyIssues: [issue(2, "fee_twice", "4261102017")] };
    render(createElement(BillingCheckAlert, { check }));
    expect(screen.getByTestId("billing-check-alert").textContent).toBe(
      "The daily renewal job missed shopsMonths it did not reach: Shop 1The money check found a mismatchOrders charged twice (1): Shop 2",
    );
  });
});
