// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useMerchantsLang } from "@/lib/console-lang";
import { FrameLangSwitch } from "./frame-lang-switch";

const Page = () => createElement("p", { "data-testid": "page" }, useMerchantsLang()[0]);

beforeEach(() => {
  window.localStorage.clear();
  document.cookie = "adminLang=; path=/; max-age=0";
});
afterEach(cleanup);

describe("the frame's عربي / EN", () => {
  it("starts on Arabic, and moves the page with it", () => {
    render(createElement("div", null, createElement(FrameLangSwitch), createElement(Page)));
    expect(screen.getByRole("button", { name: "عربي" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByTestId("page").textContent).toBe("en");
    expect(window.localStorage.getItem("adminMerchantsLang")).toBe("en");
    // The server reads it from the cookie, so the next load is English from its first draw.
    expect(document.cookie).toContain("adminLang=en");
  });
});
