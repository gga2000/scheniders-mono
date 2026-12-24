// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AdvancedFilters } from "@/types/admin";
import { AdvancedFilterBuilder } from "./advanced-filter-builder";

afterEach(cleanup);

function open(applied: AdvancedFilters | null = null) {
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(<AdvancedFilterBuilder applied={applied} onApply={onApply} onClose={onClose} />);
  const [field, operator] = screen.getAllByRole("combobox");
  const pick = (select: HTMLElement, value: string) => fireEvent.change(select, { target: { value } });
  const press = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  return { onApply, onClose, field, operator, pick, press };
}

const APPLY = /Apply Filters|طبّق الفلاتر/;
const CLEAR = /Clear all|شيل الكل/;

describe("AdvancedFilterBuilder", () => {
  it("applies the finished lines and closes", () => {
    const w = open();
    w.pick(w.field, "orders");
    w.pick(w.operator, "gte");
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "10" } });
    w.press(APPLY);
    expect(w.onApply).toHaveBeenCalledWith({
      logic: "and",
      groups: [{ logic: "and", conditions: [{ field: "orders", operator: "gte", value: "10", secondValue: undefined }] }],
    });
    expect(w.onClose).toHaveBeenCalled();
  });

  it("starts a date on its own first choice, the one the row shows", () => {
    const w = open();
    w.pick(w.field, "created_at");
    expect(w.operator).toHaveProperty("value", "before");
    fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: "2026-12-20" } });
    w.press(APPLY);
    expect(w.onApply.mock.calls[0][0].groups[0].conditions[0]).toMatchObject({ operator: "before", value: "2026-12-20" });
  });

  it("picks several for \"is any of\"", () => {
    const w = open();
    w.pick(w.operator, "in");
    w.press(/^(Active|فعّال)$/);
    w.press(/^(Paused|متوقف مؤقتاً)$/);
    w.press(APPLY);
    expect(w.onApply.mock.calls[0][0].groups[0].conditions[0].value).toEqual(["active", "limited"]);
  });

  it("opens on what the list is filtered by, and takes it off with Clear all", () => {
    const w = open({ logic: "and", groups: [{ logic: "and", conditions: [{ field: "balance", operator: "lt", value: "5000" }] }] });
    expect(w.field).toHaveProperty("value", "balance");
    w.press(CLEAR);
    w.press(APPLY);
    expect(w.onApply).toHaveBeenCalledWith(null);
  });
});
