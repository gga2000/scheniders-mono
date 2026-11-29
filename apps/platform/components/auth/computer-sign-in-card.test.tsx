import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const fetchMock = vi.fn();

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("data:image/png;base64,AA==") } }));

import { ComputerSignInCard } from "./computer-sign-in-card";

const ID = "7f3c9a2e-4b1d-4e8a-9c55-2d6b1a0e8f41";

function json(body: unknown) {
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

function renderCard(): void {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    render(<ComputerSignInCard tone="light" />, { wrapper });
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation((url: string) =>
        url === "/api/auth/computer-sign-in"
            ? json({ success: true, data: { id: ID, secret: "s".repeat(43), expires_at: new Date(Date.now() + 180_000).toISOString(), number: 47 } })
            : json({ success: true, data: { state: "waiting" } }),
    );
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("ComputerSignInCard, the code on the computer (A-02)", () => {
    it("shows the number the phone must pick, next to the code", async () => {
        renderCard();
        await waitFor(() => expect(screen.getByTestId("computer-sign-in-qr")).toBeTruthy());
        expect(screen.getByTestId("computer-sign-in-number").textContent).toBe("47");
        expect(screen.getByText("computerSignIn.number.pick")).toBeTruthy();
        expect(screen.getByText("computerSignIn.number.must")).toBeTruthy();
    });

    it("after a wrong pick on the phone, says so and hides the number", async () => {
        fetchMock.mockImplementation((url: string) =>
            url === "/api/auth/computer-sign-in"
                ? json({ success: true, data: { id: ID, secret: "s".repeat(43), expires_at: new Date(Date.now() + 180_000).toISOString(), number: 47 } })
                : json({ success: true, data: { state: "declined", reason: "wrong_number" } }),
        );
        renderCard();
        await waitFor(() => expect(screen.getByText("computerSignIn.wrongNumber")).toBeTruthy());
        expect(screen.queryByTestId("computer-sign-in-number")).toBeNull();
        expect(screen.getByTestId("computer-sign-in-refresh")).toBeTruthy();
    });
});
