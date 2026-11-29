import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResetPasskeysNote } from "./reset-passkeys-note";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k }),
    useTextDir: () => "ltr",
}));
vi.mock("@/components/auth/reset-other-sign-ins", () => ({ ResetOtherSignIns: () => <div data-testid="other-sign-ins-list" /> }));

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

    it("with no passkeys to take off, says only that the other devices were signed out", () => {
        render(<ResetPasskeysNote removed={0} />);
        expect(screen.getByText("pwreset.done.othersSignedOut")).toBeTruthy();
        expect(screen.queryByText("pwreset.done.passkeysRemoved")).toBeNull();
    });

    it("lists the other ways into the account, to remove any the owner did not add", () => {
        render(<ResetPasskeysNote removed={1} />);
        expect(screen.getByTestId("other-sign-ins-list")).toBeTruthy();
    });
});
