// @vitest-environment jsdom
// The bar stays above the open menu. A look may write its bar in a light ink
// on a photo, which cannot be read on the menu's sheet: there the bar has the
// sheet's own ink. A look with a menu sheet of its own answers for itself.

import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ClientSectionContext } from "./_types";
import { StoreBaseProvider } from "./helpers/store-context";
import { PACKS } from "./looks";
import siteHeader from "./site_header";

afterEach(cleanup);

const headers = PACKS.flatMap((pack) => Object.entries(pack.headers ?? {}));
const ctx = {
  tenant: { id: "t1", business_name: "متجر دجلة" },
  runtime: { page_id: "home", locale: "ar", now: new Date("2026-12-25T09:00:00Z") },
} as unknown as ClientSectionContext;

describe("the open menu of every look", () => {
  it.each(headers)("%s: the bar over it has its ink", async (_id, Header) => {
    const { container } = render(
      <StoreBaseProvider base="">
        <Header props={siteHeader.defaultProps} ctx={ctx} categories={[]} />
      </StoreBaseProvider>,
    );
    const toggle = await waitFor(() => {
      const button = container.querySelector("button[aria-expanded]");
      if (!button) throw new Error("no menu button yet");
      return button;
    });
    fireEvent.click(toggle);
    const bar = container.querySelector("[data-menu-drawer]")?.previousElementSibling;
    if (!(bar instanceof HTMLElement)) return;
    expect(bar.contains(toggle)).toBe(true);
    expect(bar.style.color).toBe("var(--bk-ink)");
    fireEvent.click(toggle);
    expect(bar.style.color).toBe("");
  });
});
