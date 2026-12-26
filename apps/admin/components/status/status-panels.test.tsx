// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { Incident } from "@/lib/system-status-board";
import { IncidentsPanel } from "./status-panels";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const stop = (over: Partial<Incident> = {}): Incident => ({
  part: "prime",
  started_at: "2026-12-25T09:00:00Z",
  ended_at: null,
  fact: "Prime refuses our login",
  detail: { code: "prime_login_refused", links: 4 },
  ...over,
});

const draw = (lang: ConsoleLang, incidents: Incident[]) =>
  render(createElement(ConsoleLangProvider, { lang, children: createElement(IncidentsPanel, { incidents, nowMs: NOW }) }));

afterEach(cleanup);

const OVER = "2026-12-25T09:30:00Z";

describe("what happened lately", () => {
  it("says why a part stopped in the page's language", () => {
    draw("ar", [stop({ ended_at: OVER })]);
    expect(screen.getByText("برايم رافض دخولنا").getAttribute("lang")).toBe("ar");
    expect(screen.queryByText("Prime refuses our login")).toBeNull();
    cleanup();
    draw("en", [stop({ ended_at: OVER })]);
    expect(screen.getByText(/Prime refuses our login/)).toBeTruthy();
  });

  it("says of a stop that is not over that the part still does not work, and why", () => {
    draw("en", [stop()]);
    expect(screen.getByText(/still not working/)).toBeTruthy();
    expect(screen.getByText(/Prime refuses our login/)).toBeTruthy();
  });

  it("counts a quiet stretch from when it started, not from now", () => {
    draw("en", [stop({ part: "orders", started_at: "2026-12-20T09:00:00Z", ended_at: "2026-12-20T10:00:00Z", detail: { code: "orders_stopped", minutes: 3000, lastHour: 0, usualHour: 4 } })]);
    // 3,000 minutes before 20 Dec 12:00 is 18 Dec: counted from today it would say 23 Dec.
    expect(screen.getByText(/no order since Fri 18 Dec/)).toBeTruthy();
  });

  it("keeps the stored English line of a row that has no details", () => {
    draw("ar", [stop({ ended_at: OVER, detail: {} })]);
    expect(screen.getByText("Prime refuses our login").getAttribute("lang")).toBe("en");
  });
});
