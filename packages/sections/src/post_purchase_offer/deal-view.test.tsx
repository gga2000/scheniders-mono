// @vitest-environment jsdom
// The deal page: the approved copy and numbers on screen, the real clock
// closing it at zero, and the last-chance screen. The
// overlay is portalled to <body>, so the tests read the whole document.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TO_HER, saidToHer } from "@scheniders/shared/to-her";
import { VoiceProvider } from "../helpers/voice";
import { DealOverlay, type DealCopy } from "./deal-view";
import { DEAL_COPY_DEFAULTS, resolveDealCopy } from "./deal-copy";
import type { Offer } from "./offer";

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span data-img={alt} />,
}));

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const offer: Offer = {
  kind: "deal",
  product_id: "p",
  name: "انفوي",
  image_url: "https://x/envoy.png",
  base_price: 24000,
  offer_price: 19000,
  compare_at_price: 42000,
  discount_percentage: 21,
  headline: null,
  description: null,
  expires_at: new Date(NOW + 9 * 60_000 + 42_000).toISOString(),
  attributes: [],
  total_if_added: 55750,
};

const copy: DealCopy = {
  badge: DEAL_COPY_DEFAULTS.deal_badge_i18n.ar,
  eyebrow: DEAL_COPY_DEFAULTS.deal_eyebrow_i18n.ar,
  headline: DEAL_COPY_DEFAULTS.deal_headline_i18n.ar,
  storePriceLabel: DEAL_COPY_DEFAULTS.deal_store_price_label_i18n.ar,
  hookTitle: DEAL_COPY_DEFAULTS.deal_hook_title_i18n.ar,
  acceptLabel: DEAL_COPY_DEFAULTS.deal_accept_label_i18n.ar,
  lastSub: DEAL_COPY_DEFAULTS.deal_last_sub_i18n.ar,
};

function overlay(
  screenName: "main" | "last" | "added",
  handlers: Partial<Record<"onAccept" | "onDecline" | "onExpire" | "onDone", () => void>> = {},
  shown: Offer = offer,
  words: DealCopy = copy,
) {
  return (
    <DealOverlay
      offer={shown}
      locale="ar"
      copy={words}
      deadline={NOW + 9 * 60_000 + 42_000}
      orderTotal={36750}
      screen={screenName === "added" ? { kind: "added", total: 55750 } : { kind: screenName }}
      busy={false}
      error={null}
      onAccept={handlers.onAccept ?? (() => undefined)}
      onDecline={handlers.onDecline ?? (() => undefined)}
      onExpire={handlers.onExpire ?? (() => undefined)}
      onDone={handlers.onDone ?? (() => undefined)}
    />
  );
}

const mount = (...args: Parameters<typeof overlay>) => render(overlay(...args));

describe("DealOverlay", () => {
  it("takes the focus from the page behind it, and Escape is the no thanks", () => {
    const onDecline = vi.fn();
    mount("main", { onDecline });
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" });
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it("shows the headline, the price, the ladder, the new total and a button that names the price", () => {
    mount("main");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(DEAL_COPY_DEFAULTS.deal_headline_i18n.ar)).toBeTruthy();
    expect(screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" })).toBeTruthy();
    const text = document.body.textContent ?? "";
    for (const s of ["19,000", "42,000", "24,000", "توفّر 23,000", "55,750", "09:42", "لا شكراً، ما أريد أوفّر 23,000"]) {
      expect(text).toContain(s);
    }
  });

  it("promises no extra delivery only when the total grows by the price alone", () => {
    mount("main");
    expect(document.body.textContent).toContain("بدون توصيل زيادة");
    cleanup();
    render(
      <DealOverlay
        offer={offer}
        locale="ar"
        copy={copy}
        deadline={NOW + 60_000}
        orderTotal={30000}
        screen={{ kind: "main" }}
        busy={false}
        error={null}
        onAccept={() => undefined}
        onDecline={() => undefined}
        onExpire={() => undefined}
        onDone={() => undefined}
      />,
    );
    expect(document.body.textContent).not.toContain("بدون توصيل زيادة");
  });

  it("closes itself when the clock reaches zero", () => {
    const onExpire = vi.fn();
    mount("main", { onExpire });
    act(() => {
      vi.advanceTimersByTime(9 * 60_000 + 41_000);
    });
    expect(onExpire).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExpire).toHaveBeenCalled();
  });

  it("offers the same price on the last-chance screen, and says the price goes back", () => {
    const onAccept = vi.fn();
    mount("last", { onAccept });
    const text = document.body.textContent ?? "";
    expect(text).toContain("لا تفوتك آخر فرصة");
    expect(text).toContain("19,000");
    expect(text).toContain("بعد ما تطلع، السعر يرجع");
    expect(text).toContain("24,000");
    fireEvent.click(screen.getByRole("button", { name: "إي، ضيف انفوي قبل لا يطير" }));
    expect(onAccept).toHaveBeenCalled();
  });

  it("names another perfume on the last chance, in the price card and on the button", () => {
    const fusion: Offer = { ...offer, product_id: "f", name: "فيوجن", base_price: 36750, offer_price: 33000, compare_at_price: 45000 };
    mount("last", {}, fusion);
    const card = screen.getByText("33,000").closest("div.rounded-2xl");
    expect(card?.textContent).toContain("فيوجن");
    expect(screen.getByRole("button", { name: "إي، ضيف فيوجن قبل لا يطير" })).toBeTruthy();
  });
});

describe("DealOverlay ways out and after a yes", () => {
  it("keeps a no-thanks under the gold button, on screen without scrolling", () => {
    const onDecline = vi.fn();
    mount("main", { onDecline });
    const bar = screen.getByRole("button", { name: "ضيف انفوي لطلبي بـ 19,000" }).parentElement;
    const skip = Array.from(bar?.querySelectorAll("button") ?? []).find((b) => b.textContent === "لا شكراً");
    expect(skip).toBeTruthy();
    if (skip) fireEvent.click(skip);
    expect(onDecline).toHaveBeenCalled();
  });

  it("shows what was added, marked new, and the order's new total, until the shopper closes it", () => {
    const onDone = vi.fn();
    const onExpire = vi.fn();
    mount("added", { onDone, onExpire });
    const text = document.body.textContent ?? "";
    for (const s of ["انضاف لطلبك", "انفوي", "جديد", "مجموع طلبك هسه", "55,750"]) expect(text).toContain(s);
    // The clock no longer closes it once the deal is taken.
    act(() => {
      vi.advanceTimersByTime(11 * 60_000);
    });
    expect(onExpire).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "تمام، شوف طلبي" }));
    expect(onDone).toHaveBeenCalled();
  });
});

describe("DealOverlay placement", () => {
  it("renders at the top of the page, outside the section box that a scroll reveal may hide", () => {
    const host = document.createElement("div");
    host.style.transform = "translateY(28px)";
    document.body.appendChild(host);
    render(
      <DealOverlay
        offer={offer}
        locale="ar"
        copy={copy}
        deadline={NOW + 60_000}
        orderTotal={36750}
        screen={{ kind: "main" }}
        busy={false}
        error={null}
        onAccept={() => undefined}
        onDecline={() => undefined}
        onExpire={() => undefined}
        onDone={() => undefined}
      />,
      { container: host },
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.parentElement).toBe(document.body);
    expect(host.contains(dialog)).toBe(false);
    host.remove();
  });
});

describe("DealOverlay in a shop for women", () => {
  /** The lines on screen that still speak to a man. */
  const toAMan = () => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const lines: string[] = [];
    while (texts.nextNode()) lines.push((texts.currentNode as Text).data);
    return lines.filter((line) => saidToHer(line) !== line);
  };

  it.each(["main", "last", "added"] as const)("says the %s screen to a woman", (screenName) => {
    const { unmount } = mount(screenName);
    expect(toAMan()).not.toEqual([]);
    unmount();
    render(<VoiceProvider voice={TO_HER}>{overlay(screenName, {}, offer, resolveDealCopy(undefined, {}, "ar", saidToHer))}</VoiceProvider>);
    expect(screen.getByRole("dialog").textContent).toContain(offer.name);
    expect(toAMan()).toEqual([]);
  });
});
