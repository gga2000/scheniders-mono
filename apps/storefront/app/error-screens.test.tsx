// @vitest-environment jsdom
// The retry button loads the page again. `reset`, which it used, only redraws
// what the browser already has, so after a server failure it did nothing.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/sentry-browser", () => ({ captureException: vi.fn() }));

import GlobalError from "./global-error";

afterEach(() => vi.unstubAllGlobals());

it("the last-resort screen reloads the whole page", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(<GlobalError error={new Error("boom")} />));
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  await act(async () => host.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(reload).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});
