import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { TeamPageHeader } from "./team-page-header";

// /team had no way to invite a teammate (new-merchant test C9): the owner had
// to find Settings › Team. The header now opens the same invite.

const renderHeader = (handlers: { onInvite: () => void; onRefresh: () => void }) =>
    render(
        <LanguageProvider>
            <TeamPageHeader
                isConnected
                refreshing={false}
                onRefresh={handlers.onRefresh}
                timeRange="week"
                onTimeRangeChange={() => undefined}
                onInvite={handlers.onInvite}
            />
        </LanguageProvider>,
    );

afterEach(() => {
    cleanup();
    localStorage.removeItem("schneiders_language");
});

describe("TeamPageHeader", () => {
    it("offers the invite, and it opens the invite only", () => {
        const handlers = { onInvite: vi.fn(), onRefresh: vi.fn() };
        renderHeader(handlers);

        fireEvent.click(screen.getByRole("button", { name: "دعوة عضو" }));
        expect(handlers.onInvite).toHaveBeenCalledTimes(1);
        expect(handlers.onRefresh).not.toHaveBeenCalled();
    });

    it("reads in English too", async () => {
        localStorage.setItem("schneiders_language", "en");
        renderHeader({ onInvite: vi.fn(), onRefresh: vi.fn() });
        await waitFor(() => expect(screen.getByRole("button", { name: "Invite a teammate" })).toBeTruthy());
    });
});
