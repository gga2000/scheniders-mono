// @vitest-environment jsdom
// The owner card names one time to call. A shop that turned its renewal off
// and was also promised a call has two: which one counts is said in words.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { NextCall } from "./next-call";

afterEach(cleanup);

// 15:00 in Baghdad on Wed 16 December.
const NOW = new Date("2026-12-16T12:00:00Z");
const TASK = "00000000-0000-4000-8000-0000000000d1";
const TODAY_18: WindowFacts["renewal_call"] = { due_at: "2026-12-16T15:00:00Z", topic: "renewal_price" };
const promise = (due_at: string): WindowFacts["call_back"] => ({ task_id: TASK, due_at });

function show(facts: { renewal?: WindowFacts["renewal_call"]; promised?: WindowFacts["call_back"]; formOpen?: boolean; lang?: ConsoleLang }) {
  const { container } = render(
    <ConsoleLangProvider lang={facts.lang ?? "en"}>
      <NextCall renewal={facts.renewal ?? null} promised={facts.promised ?? null} formOpen={facts.formOpen ?? false} now={NOW} />
    </ConsoleLangProvider>,
  );
  return container;
}

describe("the next call on the owner card", () => {
  it("is nothing for a shop nobody has to call", () => {
    expect(show({}).textContent).toBe("");
  });

  it("is the promise alone, with its time", () => {
    expect(show({ promised: promise("2026-12-17T07:00:00Z") }).textContent).toBe("We promised to call tomorrow 10:00");
  });

  it("says why a shop left and the last moment to call it", () => {
    show({ renewal: TODAY_18 });
    expect(screen.getByText("Turned renewal off: the price")).toBeTruthy();
    expect(screen.getByText("Call them today before 18:00").className).toContain("font-semibold");
  });

  it("names a later promise apart, and that one call covers both", () => {
    const box = show({ renewal: TODAY_18, promised: promise("2026-12-17T07:00:00Z") });
    expect(screen.getByText("We also promised a call tomorrow 10:00. One call covers both.")).toBeTruthy();
    expect(box.querySelectorAll(".font-semibold")).toHaveLength(1);
    cleanup();
    show({ renewal: TODAY_18, promised: promise("2026-12-17T07:00:00Z"), lang: "ar" });
    expect(screen.getByText("اتصل بيه اليوم قبل 18:00")).toBeTruthy();
    expect(screen.getByText("ووعدناه باتصال باجر 10:00. اتصال واحد يكفي للشغلتين.")).toBeTruthy();
  });

  it("lets a sooner promise lead, with no second time beside it", () => {
    const box = show({ renewal: TODAY_18, promised: promise("2026-12-16T13:00:00Z") });
    expect(screen.getByText("We promised to call today 16:00").className).toContain("font-semibold");
    expect(box.textContent).not.toContain("18:00");
  });

  it("says a late call is late", () => {
    show({ renewal: { due_at: "2026-12-16T09:00:00Z", topic: "renewal_price" } });
    expect(screen.getByText("Call them now, it was due today 12:00")).toBeTruthy();
  });

  it("leaves the reason to the call form while that is open", () => {
    expect(show({ renewal: TODAY_18, formOpen: true }).textContent).toBe("");
  });
});
