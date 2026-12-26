/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmEmailStrip } from "./confirm-email-strip";

const auth: { user: { app_metadata: Record<string, unknown> } | null } = { user: null };
const line = vi.hoisted(() => ({ downloads: 0 }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("./confirm-email-line", () => {
    line.downloads += 1;
    return { ConfirmEmailLine: ({ className }: { className?: string }) => <p data-testid="line" className={className} /> };
});

function openAt(address: string, user: typeof auth.user) {
    window.history.replaceState(null, "", address);
    auth.user = user;
    return render(<ConfirmEmailStrip className="wide" />);
}

afterEach(cleanup);

describe("ConfirmEmailStrip", () => {
    // First: a module is downloaded once per file.
    it("downloads nothing for an owner whose email is confirmed", async () => {
        openAt("/orders", { app_metadata: {} });
        await new Promise((done) => setTimeout(done, 20));
        expect(line.downloads).toBe(0);
        expect(screen.queryByTestId("line")).toBeNull();
    });

    it("brings the line while the email waits, and keeps it when it is confirmed", async () => {
        const { rerender } = openAt("/orders", { app_metadata: { email_unproven: true } });
        await waitFor(() => expect(screen.getByTestId("line").className).toBe("wide"));
        auth.user = { app_metadata: {} };
        rerender(<ConfirmEmailStrip className="wide" />);
        expect(screen.queryByTestId("line")).not.toBeNull();
    });

    it("brings the line on the page a pressed link opened", async () => {
        openAt("/orders?email=confirmed", { app_metadata: {} });
        await waitFor(() => expect(screen.queryByTestId("line")).not.toBeNull());
    });
});
