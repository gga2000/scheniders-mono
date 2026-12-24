// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MerchantsThinBar } from "./merchants-thin-bar";

afterEach(cleanup);
const onClear = vi.fn();
const onFull = vi.fn();
const draw = (props: { count?: number; filtersOn?: number; selectedCount?: number }) =>
  render(
    <MerchantsThinBar
      count={props.count}
      search={<input aria-label="search" />}
      filters={<p>the filters</p>}
      filtersOn={props.filtersOn ?? 0}
      selectedCount={props.selectedCount ?? 0}
      onClearSelection={onClear}
      onFull={onFull}
    />,
  );

describe("MerchantsThinBar", () => {
  it("shows a dash, not 0 shops, before the list is read", () => {
    draw({});
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.queryByText(/0 shops/)).toBeNull();
  });

  it("says how many shops and how many filters are on", () => {
    draw({ count: 1, filtersOn: 2 });
    expect(screen.getByText("1 shop")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filters, 2 on" }));
    expect(screen.getByText("the filters")).toBeTruthy();
  });

  it("shows what is ticked only when something is, and clears it", () => {
    draw({ count: 3 });
    expect(screen.queryByText(/selected/)).toBeNull();
    cleanup();
    draw({ count: 3, selectedCount: 2 });
    expect(screen.getByText("2 selected")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(onClear).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Full toolbar" }));
    expect(onFull).toHaveBeenCalledOnce();
  });
});
