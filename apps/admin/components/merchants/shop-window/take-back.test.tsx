// @vitest-environment jsdom
// Money added by hand can be taken back for half an hour, by a super admin.
// Whoever cannot do it reads whom to tell, never that they can.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";

const sent = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/lib/send-json", () => ({ postJson: sent.post }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TakeBackStrip } from "./take-back";

const NOW = new Date("2026-12-16T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

function show({ canTakeBack = true, minutes = 4, by = "Ali", lang = "en" }: { canTakeBack?: boolean; minutes?: number; by?: string | null; lang?: ConsoleLang } = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLangProvider lang={lang}>
        <TakeBackStrip shopId="a" now={NOW} canTakeBack={canTakeBack} line={{ txId: "tx", amount: 25_000, at: minutesAgo(minutes), by }} />
      </ConsoleLangProvider>
    </QueryClientProvider>,
  ).container;
}

afterEach(() => {
  cleanup();
  sent.post.mockReset();
});

describe("money added by hand", () => {
  it("says who added how much, and how long it can still be taken back", () => {
    const text = show().textContent;
    expect(text).toContain("Ali added 25,000 IQD · 4 min ago");
    expect(text).toContain("26 min left to take it back if it was a mistake");
  });

  it("tells whoever cannot take it back to tell Ali, with no button", () => {
    const text = show({ canTakeBack: false, minutes: 27 }).textContent;
    expect(text).toContain("If it was a mistake, tell Ali to take it back. 3 min left.");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("holds the amount and the name in their own direction inside an Arabic line", () => {
    const box = show({ lang: "ar", canTakeBack: false, minutes: 27 });
    expect([...box.querySelectorAll("bdi")].map((part) => part.textContent)).toEqual(["Ali", "25,000 IQD"]);
    expect(box.textContent).toContain("إذا انضافت بالغلط، كول لـ Ali يسحبها. باقي 3 دقايق.");
  });

  it("names nobody when the log holds no name", () => {
    expect(show({ by: null }).textContent).toContain("Added: 25,000 IQD");
  });

  it("asks why before it takes the money back, and names the amount on the button", async () => {
    sent.post.mockResolvedValue({ success: true });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Take it back" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Write why first" }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Why the money is taken back"), { target: { value: "wrong shop" } });
    fireEvent.click(screen.getByRole("button", { name: "Take back 25,000 IQD" }));
    await waitFor(() => expect(sent.post).toHaveBeenCalledWith("/api/merchants/a/window/take-back", { tx_id: "tx", reason: "wrong shop" }));
  });

  it("is gone once the half hour is over", () => {
    expect(show({ minutes: 31 }).textContent).toBe("");
  });
});
