// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/report-error", () => ({ reportError }));
vi.mock("@/lib/page-texts", () => ({ HAS_ALL_TEXTS: false, pageTexts: { "a.here": "هنا" } }));
vi.mock("@/lib/i18n-ar", () => ({ ar: { "a.here": "هنا", "b.unsent": "ما وصل" } }));

beforeEach(() => { vi.resetModules(); reportError.mockClear(); });
afterEach(() => vi.clearAllMocks());

describe("textMissing", () => {
    it("fetches every text, says they were added, and reports the key the build did not send", async () => {
        const { onTextsAdded, textMissing, textsVersion } = await import("./missing-texts");
        const { pageTexts } = await import("./page-texts");
        const added = vi.fn();
        onTextsAdded(added);
        textMissing("b.unsent");
        await vi.waitFor(() => expect(added).toHaveBeenCalledTimes(1));
        expect(textsVersion()).toBe(1);
        expect(pageTexts["b.unsent"]).toBe("ما وصل");
        expect(reportError.mock.calls[0][0].message).toContain("b.unsent");
    });

    it("reports nothing for a key no dictionary has", async () => {
        const { onTextsAdded, textMissing } = await import("./missing-texts");
        const added = vi.fn();
        onTextsAdded(added);
        textMissing("no.such.key");
        await vi.waitFor(() => expect(added).toHaveBeenCalled());
        expect(reportError).not.toHaveBeenCalled();
    });
});
