// @vitest-environment jsdom
// =====================================================================
// newsletter_inline — what the shopper reads after signing up
// =====================================================================
// The sign-up route stores the address and sends nothing, so the success
// line confirms the sign-up and never sends the shopper to their inbox.
// The block says what the footer's sign-up says (the chrome strings), so
// the two cannot drift apart again.
// =====================================================================

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { LocaleCode } from "@scheniders/shared";
import newsletter_inline from "./newsletter_inline";
import { chromeString } from "./helpers/chrome-strings";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The line the block shows under its form once the sign-up answers. */
async function signUp(locale: LocaleCode, ok: boolean): Promise<string> {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ok }), { status: ok ? 200 : 500 })),
  );
  const Section = newsletter_inline.render;
  const view = render(
    <Section
      props={newsletter_inline.defaultProps}
      ctx={{
        tenant: { id: "t1", business_name: "متجر العطور", slug: "shop", status: "active", branding: {} },
        runtime: {
          page_id: "home",
          breakpoint: "mobile",
          locale,
          audience_segments: [],
          ab_test_arms: {},
          now: new Date("2026-11-29T00:00:00Z"),
        },
        products: [],
        categories: [],
      }}
    />,
  );
  const input = view.container.querySelector<HTMLInputElement>('input[type="email"]');
  const form = view.container.querySelector("form");
  if (!input || !form) throw new Error("no sign-up form");
  fireEvent.change(input, { target: { value: "shopper@example.com" } });
  await act(async () => {
    fireEvent.submit(form);
  });
  return Array.from(view.container.querySelectorAll("form ~ p"))
    .map((line) => line.textContent ?? "")
    .join("\n");
}

describe("newsletter_inline", () => {
  it.each(["ar", "en"] as const)("confirms the sign-up in %s and sends nobody to an inbox", async (locale) => {
    const text = await signUp(locale, true);
    expect(text).toContain(chromeString("newsletter_success", locale));
    expect(text).not.toMatch(/بريدك|inbox/);
  });

  it.each(["ar", "en", "ku"] as const)("says in %s that the sign-up did not go through", async (locale) => {
    const text = await signUp(locale, false);
    expect(text).toContain(chromeString("newsletter_error", locale));
  });

  it("names the sign-up, not a generic error, in English", () => {
    expect(chromeString("newsletter_error", "en")).toBe("We couldn't sign you up. Try again.");
  });
});
