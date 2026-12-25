// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { keepPhoneScreen, onPhoneScreen } from "./phone-screen-units";

describe("onPhoneScreen", () => {
  it.each([
    ["height: 100svh", "height: 560px"],
    ["min-height: max(600px, calc(100svh - 4.5rem))", "min-height: max(600px, calc(560px - 4.5rem))"],
    ["height: min(82dvh, 760px)", "height: min(459.2px, 760px)"],
    ["--cm: min(4.1px, .5vh)", "--cm: min(4.1px, 2.8px)"],
    ["width: 100vw; height: 3rem", "width: 100vw; height: 3rem"],
  ])("reads %s as a phone's", (css, on) => {
    expect(onPhoneScreen(css)).toBe(on);
  });
});

describe("keepPhoneScreen", () => {
  afterEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
  });

  it("sizes the page's rules, and what a section brings later", async () => {
    const sheet = document.head.appendChild(document.createElement("style"));
    sheet.textContent = ".hero { height: 50vh } @media (min-width: 1px) { .hero { height: 100vh } }";
    const stop = keepPhoneScreen();
    const rules = (el: HTMLStyleElement): string => Array.from(el.sheet?.cssRules ?? [], (r) => r.cssText).join(" ");
    expect(rules(sheet)).toContain("height: 280px");
    expect(rules(sheet)).toContain("height: 560px");

    const section = document.body.appendChild(document.createElement("section"));
    section.style.height = "10vh";
    const own = section.appendChild(document.createElement("style"));
    own.textContent = ".lane { height: 20vh }";
    await new Promise((r) => setTimeout(r, 0));
    expect(section.style.height).toBe("56px");
    expect(rules(own)).toContain("height: 112px");
    stop();
  });
});
