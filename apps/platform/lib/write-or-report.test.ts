import { afterEach, expect, it, vi } from "vitest";
import { writeOrReport } from "./write-or-report";

afterEach(() => vi.restoreAllMocks());

it("answers true and stays quiet when the row was saved", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await writeOrReport(Promise.resolve({ error: null }), "log")).toBe(true);
    expect(error).not.toHaveBeenCalled();
});

it("reports the refusal supabase-js answers instead of throwing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = Promise.resolve({ error: { message: "canceling statement due to statement timeout", code: "57014" } });
    expect(await writeOrReport(refused, "send log of order 7")).toBe(false);
    expect(error).toHaveBeenCalledWith("[write] send log of order 7 not saved: canceling statement due to statement timeout (57014)");
});
