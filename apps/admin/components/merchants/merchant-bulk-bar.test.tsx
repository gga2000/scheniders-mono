// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AdminAction } from "@/types/admin";

/*
 * /api/bulk takes at most 100 shops. Staff ticked 150, opened Extend Trial,
 * typed the reason and only learned of the limit at Confirm. The bar says it
 * as soon as more than 100 are ticked and keeps the /api/bulk steps off;
 * Export (up to 5,000) stays on.
 */

const held: { can: (action: AdminAction) => boolean } = { can: () => true };
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => held.can }));

const { MerchantBulkBar } = await import("./merchant-bulk-bar");
const bar = (selectedCount: number) =>
  render(<MerchantBulkBar selectedCount={selectedCount} onClearSelection={() => {}} onBulkAction={() => {}} />);
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  held.can = () => true;
});

describe("MerchantBulkBar over 100 shops", () => {
  it("says the limit and keeps the bulk steps off, Export on", () => {
    bar(150);

    expect(screen.getByRole("status").textContent).toBe("Pick at most 100 shops (150 ticked).");
    expect(button("Top up").disabled).toBe(true);
    expect(button("Extend trial").disabled).toBe(true);
    expect(button("Change plan").disabled).toBe(true);
    expect(button("Assign owner").disabled).toBe(true);
    expect(button("Export").disabled).toBe(false);
  });

  it("says nothing and keeps every step on at 100", () => {
    bar(100);

    expect(screen.queryByRole("status")).toBeNull();
    for (const name of ["Assign owner", "Top up", "Extend trial", "Change plan", "Export"]) expect(button(name).disabled).toBe(false);
  });
});

describe("MerchantBulkBar Assign owner", () => {
  it("comes first among the actions and sends its key", () => {
    const onBulkAction = vi.fn();
    render(<MerchantBulkBar selectedCount={3} onClearSelection={() => {}} onBulkAction={onBulkAction} compare={false} />);

    const labels = screen.getAllByRole("button").map((b) => b.textContent);
    expect(labels.slice(1)).toEqual(["Assign owner", "Top up", "Extend trial", "Export", "Change plan"]);
    fireEvent.click(button("Assign owner"));
    expect(onBulkAction).toHaveBeenCalledWith("assign-owner");
  });

  it("is left out without handle_support or bulk_action, as the server asks both", () => {
    held.can = (action) => action !== "handle_support";
    bar(3);
    expect(screen.queryByRole("button", { name: "Assign owner" })).toBeNull();

    cleanup();
    held.can = (action) => action !== "bulk_action";
    bar(3);
    expect(screen.queryByRole("button", { name: "Assign owner" })).toBeNull();
  });
});
