// @vitest-environment jsdom
// The retry buttons load the page again. `reset`, which they used, only redraws
// what the browser already has, so after a server failure it did nothing.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));

import DashboardError from "./(dashboard)/error";
import GlobalError from "./global-error";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("error screens", () => {
  it("the last-resort screen reloads the whole page", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    render(createElement(GlobalError, { error: new Error("boom") }));
    fireEvent.click(screen.getByRole("button"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("a console page asks the server again", () => {
    const retry = vi.fn();
    render(createElement(DashboardError, { error: new Error("boom"), retry }));
    fireEvent.click(screen.getByRole("button"));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
