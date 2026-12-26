import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCart } from "@/lib/cart-store";
import { PreviewSettingSpot } from "./preview-setting-spot";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const EDITOR = "http://localhost:3000";
const real = window.parent;
const post = vi.fn();
let root: Root;

function ask(data: object, origin = EDITOR): void {
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { origin, data: { source: "schn-editor", type: "setting_spot", ...data } }));
  });
}

describe("PreviewSettingSpot", () => {
  beforeEach(() => {
    post.mockReset();
    root = createRoot(document.body.appendChild(document.createElement("div")));
    vi.spyOn(document, "referrer", "get").mockReturnValue(`${EDITOR}/`);
    Element.prototype.scrollIntoView = vi.fn();
    Object.defineProperty(window, "parent", { configurable: true, value: { postMessage: post } });
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    Object.defineProperty(window, "parent", { configurable: true, value: real });
    useCart.getState().setCoupon(null);
    document.body.innerHTML = "";
  });

  it("rings the line, and tells the editor when it is gone", async () => {
    act(() => root.render(<PreviewSettingSpot />));
    const line = document.body.appendChild(document.createElement("div"));
    line.setAttribute("data-receipt-line", "delivery");
    ask({ part: "delivery" });
    await vi.waitFor(() => expect(line.hasAttribute("data-editor-spot")).toBe(true));
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ type: "part_shown", shown: true }), EDITOR);
    line.remove();
    await vi.waitFor(() =>
      expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ type: "part_shown", shown: false }), EDITOR),
    );
  });

  it("puts the merchant's code on the sample cart", async () => {
    act(() => root.render(<PreviewSettingSpot />));
    ask({ part: "discount", coupon: { code: "HALA", type: "percent", value: 10 } });
    await vi.waitFor(() => expect(useCart.getState().coupon?.code).toBe("HALA"));
  });

  it("writes the governorate the merchant is pricing in the form's address box", () => {
    const written = vi.fn();
    act(() =>
      root.render(
        <>
          <textarea name="address" value="" onChange={(e) => written(e.target.value)} />
          <PreviewSettingSpot />
        </>,
      ),
    );
    ask({ part: "delivery", governorate: "BA" });
    expect(written.mock.calls).toEqual([["البصرة"]]);
  });

  it("ignores other pages and unknown parts", async () => {
    act(() => root.render(<PreviewSettingSpot />));
    ask({ part: "discount", coupon: { code: "EVIL", type: "percent", value: 99 } }, "https://evil.test");
    ask({ part: "nothing", coupon: { code: "EVIL", type: "percent", value: 99 } });
    await new Promise((r) => setTimeout(r, 50));
    expect(useCart.getState().coupon ?? null).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
