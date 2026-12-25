/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Account = { id: string; app_metadata: Record<string, unknown> } | null;
const auth: { user: Account } = { user: null };
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));

const waiting: Account = { id: "u1", app_metadata: { email_unproven: true } };
const confirmed: Account = { id: "u1", app_metadata: {} };

/** A page as it opens: the strip reads the address once per page load. */
async function openAt(address: string, user: Account) {
    window.history.replaceState(null, "", address);
    auth.user = user;
    vi.resetModules();
    const { ConfirmEmailStrip } = await import("./confirm-email-strip");
    const { useConfirmEmailStore } = await import("@/store/use-confirm-email-store");
    const { rerender } = render(<ConfirmEmailStrip />);
    return {
        store: useConfirmEmailStore,
        become: (next: Account) => {
            auth.user = next;
            rerender(<ConfirmEmailStrip />);
        },
    };
}
const asks = () => screen.queryByTestId("confirm-email-strip");
const good = () => screen.queryByTestId("email-confirmed-line");

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("ConfirmEmailStrip", () => {
    it("is there for an owner whose email nobody has confirmed, and opens the window", async () => {
        const { store } = await openAt("/orders", waiting);
        fireEvent.click(screen.getByTestId("confirm-email-strip"));
        expect(store.getState()).toMatchObject({ open: true, reason: null });
    });

    it.each([
        ["a confirmed account", confirmed],
        ["nobody signed in", null],
    ])("shows nothing for %s", async (_who, user) => {
        await openAt("/orders", user);
        expect(asks()).toBeNull();
        expect(good()).toBeNull();
    });

    it("turns green for a moment when the link is pressed on another device", async () => {
        const { become } = await openAt("/orders", waiting);
        become(confirmed);
        expect(asks()).toBeNull();
        expect(good()?.textContent).toBe("confirmEmail.done");
        act(() => void vi.advanceTimersByTime(8_000));
        expect(good()).toBeNull();
    });

    it("says it once on the page the link opened, and leaves the address clean", async () => {
        const { become } = await openAt("/orders?view=cards&email=confirmed", confirmed);
        expect(good()).not.toBeNull();
        expect(window.location.search).toBe("?view=cards");
        act(() => void vi.advanceTimersByTime(8_000));
        expect(good()).toBeNull();
        become(null);
        become(confirmed);
        expect(good()).toBeNull();
    });

    it("says nothing to somebody else who signs in on this page", async () => {
        const { become } = await openAt("/orders", waiting);
        become({ id: "u2", app_metadata: {} });
        expect(good()).toBeNull();
        expect(asks()).toBeNull();
    });
});
