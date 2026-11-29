import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResetPasskeysNote } from "./reset-passkeys-note";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k }),
    useTextDir: () => "ltr",
}));

describe("ResetPasskeysNote", () => {
    afterEach(cleanup);

    it("says the passkeys went and can be added again in Settings", () => {
        render(<ResetPasskeysNote removed={2} />);
        expect(screen.getByText("pwreset.done.passkeysRemoved")).toBeTruthy();
        expect(screen.getByText("pwreset.done.openSettings").closest("a")?.getAttribute("href")).toBe("/settings");
        expect(screen.getByText("pwreset.done.continue").closest("a")?.getAttribute("href")).toBe("/orders");
    });

    it("says so when they could not be taken off", () => {
        render(<ResetPasskeysNote removed={null} />);
        expect(screen.getByText("pwreset.done.passkeysKept")).toBeTruthy();
        expect(screen.queryByText("pwreset.done.passkeysRemoved")).toBeNull();
    });
});
