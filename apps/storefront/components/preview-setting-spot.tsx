"use client";

// =====================================================================
// PreviewSettingSpot — the line a settings screen is about
// =====================================================================
// Beside its points, delivery fees and discount screens the editor shows
// the shop's real checkout. This plays the shopper there: it puts the
// merchant's code on the cart, writes a governorate in the address, brings the
// line the screen changes into view with a ring around it, and tells the
// editor whether that line is on the page at all (`part_shown`), so the
// editor can say why when it is not.
//
//   { source: "schn-editor", type: "setting_spot",
//     part, coupon?, governorate? }
// =====================================================================

import { useEffect } from "react";
import type { DiscountCode } from "@scheniders/shared";
import { governorateLabel } from "@scheniders/shared/governorates";
import { useCart } from "@/lib/cart-store";
import { isAllowedParentOrigin, platformTargetOrigin } from "@/lib/preview-origin";

export type SettingPart = "points" | "delivery" | "discount";

const PART: Record<SettingPart, string> = {
  points: "[data-points-to-earn]",
  delivery: '[data-receipt-line="delivery"]',
  discount: '[data-receipt-line="discount"]',
};

/** How long the line may be missing before the editor hears it is not there:
 *  the page draws a new setting in more than one step. */
const ABSENT_MS = 400;

const RING_CSS = `
[data-editor-spot] { outline: 3px solid #f7db17; outline-offset: 5px; border-radius: 6px; }
`;

interface SpotMessage {
  part: SettingPart;
  coupon: DiscountCode | null;
  governorate: string | null;
}

function readSpot(data: unknown): SpotMessage | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { source?: string; type?: string; part?: string; coupon?: unknown; governorate?: unknown };
  if (d.source !== "schn-editor" || d.type !== "setting_spot" || !d.part || !(d.part in PART)) return null;
  const coupon = d.coupon as Partial<DiscountCode> | null | undefined;
  return {
    part: d.part as SettingPart,
    coupon: coupon && typeof coupon.code === "string" && typeof coupon.value === "number" ? (coupon as DiscountCode) : null,
    governorate: typeof d.governorate === "string" ? d.governorate : null,
  };
}

/** Writes the governorate the way a shopper does, in the form's address box,
 *  so every price on the page follows it. */
function writeGovernorate(code: string): void {
  const box = document.querySelector<HTMLTextAreaElement>('textarea[name="address"]');
  const name = governorateLabel(code, "ar");
  if (!box || box.value === name) return;
  // React reads an input event only when the value was set past its own
  // tracking, on the element's prototype.
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, name);
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

export function PreviewSettingSpot(): null {
  useEffect(() => {
    if (window.parent === window) return;
    const origin = platformTargetOrigin();
    let spot: SpotMessage | null = null;
    let marked: Element | null = null;
    let told: boolean | null = null;
    let frame = 0;
    let absent = 0;

    const style = document.createElement("style");
    style.textContent = RING_CSS;
    document.head.appendChild(style);

    const find = (): Element | null => (spot ? document.querySelector(PART[spot.part]) : null);
    const tell = (shown: boolean): void => {
      if (!spot || shown === told || !origin) return;
      told = shown;
      window.parent.postMessage({ source: "schn-preview", type: "part_shown", part: spot.part, shown }, origin);
    };
    const mark = (): void => {
      frame = 0;
      if (!spot) return;
      const line = find();
      if (line !== marked) {
        marked?.removeAttribute("data-editor-spot");
        line?.setAttribute("data-editor-spot", "");
        line?.scrollIntoView({ block: "center" });
        marked = line;
      }
      if (line) {
        tell(true);
      } else if (!absent) {
        absent = window.setTimeout(() => {
          absent = 0;
          tell(find() !== null);
        }, ABSENT_MS);
      }
    };
    const soon = (): void => {
      if (!frame) frame = requestAnimationFrame(mark);
    };
    // The page draws again on every change; the line can come and go with it.
    const watcher = new MutationObserver(soon);

    const onMessage = (e: MessageEvent): void => {
      if (!isAllowedParentOrigin(e.origin)) return;
      const next = readSpot(e.data);
      if (!next) return;
      if (!spot) watcher.observe(document.body, { childList: true, subtree: true });
      spot = next;
      told = null;
      useCart.getState().setCoupon(next.coupon);
      if (next.governorate) writeGovernorate(next.governorate);
      soon();
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      watcher.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(absent);
      marked?.removeAttribute("data-editor-spot");
      style.remove();
    };
  }, []);
  return null;
}
