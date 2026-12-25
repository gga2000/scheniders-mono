// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { StaffPayPerson } from "@/lib/staff-pay";

let read: Record<string, unknown>;
const markPaid = vi.fn();
const undoPaid = vi.fn();
const asked: string[] = [];
vi.mock("@/hooks/use-staff-pay", () => ({
  useStaffPayMonth: (month: string) => {
    asked.push(month);
    return read;
  },
  useStaffPayPaid: () => ({ mark: { mutate: markPaid, isPending: false, error: null }, undo: { mutate: undoPaid, isPending: false, error: null } }),
}));

const { StaffPayPanel } = await import("./staff-pay-panel");

const NOOR = "a0000000-0000-4000-8000-000000000002";
const noor: StaffPayPerson = { id: NOOR, name: "Noor", active: true, amount_iqd: 253_000, payment: null };
const paid: StaffPayPerson = { ...noor, payment: { id: "p1", amount_iqd: 253_000, payers: 3, at: "2026-12-23T09:00:00Z", by: "Ali" } };

function show(...people: StaffPayPerson[]) {
  read = {
    data: { month: "2026-12", this_month: "2026-12", first_month: "2026-11", final: false, payers: 3, people },
    isLoading: false, isRefetchError: false, error: null, isFetching: false, dataUpdatedAt: 0, refetch: vi.fn(),
  };
  return render(createElement(StaffPayPanel, { employees: [] }));
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T09:00:00Z"), toFake: ["Date"] });
  asked.length = 0;
  markPaid.mockClear();
  undoPaid.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Team > Commissions, staff pay by month", () => {
  it("opens on this month and goes back to the first with staff pay, never forward", () => {
    show(noor);
    expect(asked[0]).toBe("2026-12");
    expect(screen.getByLabelText("Month after").hasAttribute("disabled")).toBe(true);
    expect([...screen.getByLabelText<HTMLSelectElement>("Month").options].map((o) => o.value)).toEqual(["2026-12", "2026-11"]);
    fireEvent.click(screen.getByLabelText("Month before"));
    expect(asked.at(-1)).toBe("2026-11");
  });

  it("asks once more with the name, the month and the amount before it records", () => {
    show(noor);
    fireEvent.click(screen.getByRole("button", { name: "Mark as paid" }));
    expect(markPaid).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    for (const words of ["Noor", "Dec 2026", "253,000 IQD", "is not finished"]) expect(dialog.textContent).toContain(words);
    fireEvent.click([...dialog.querySelectorAll("button")].find((b) => b.textContent === "Mark as paid") ?? dialog);
    expect(markPaid.mock.calls[0][0]).toEqual({ person_id: NOOR, month: "2026-12", amount_iqd: 253_000 });
  });

  it("says when it was paid and by whom, and undoes that mark", () => {
    show(paid);
    expect(screen.getByText("Paid 23 Dec")).toBeTruthy();
    expect(screen.getByText(/marked by Ali/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo the mark" }));
    expect(undoPaid.mock.calls[0][0]).toBe("p1");
  });

  it("keeps the paid amount when more shops pay later", () => {
    show({ ...paid, amount_iqd: 255_000 });
    expect(screen.getByText("Paid 253,000 IQD, now 255,000 IQD")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mark as paid" })).toBeNull();
  });

  it("shows no zero when the read failed", () => {
    show();
    cleanup();
    read = { ...read, data: undefined, error: new Error("500") };
    render(createElement(StaffPayPanel, { employees: [] }));
    expect(screen.getByText(/this month's staff pay/).textContent).toContain("Could not load");
  });
});
