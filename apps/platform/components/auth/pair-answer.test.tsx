import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const authedFetch = vi.fn();
const rememberComputerOpened = vi.fn();

// t(key, fallback) gives the fallback, t(key, vars) the key and the values.
function t(key: string, fallbackOrVars?: string | Record<string, string | number>): string {
    if (typeof fallbackOrVars === "string") return fallbackOrVars;
    return fallbackOrVars ? `${key} ${Object.values(fallbackOrVars).join(" | ")}` : key;
}

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1", isLoading: false }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-store-name", () => ({ useStoreName: () => ({ data: "متجر النور" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (...args: unknown[]) => authedFetch(...args) }));
vi.mock("@/lib/computer-setup-hints", () => ({ rememberComputerOpened: () => rememberComputerOpened() }));

import { PairAnswer } from "./pair-answer";

const ID = "7f3c9a2e-4b1d-4e8a-9c55-2d6b1a0e8f41";

function json(status: number, body: unknown) {
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

const detail = {
    success: true,
    data: { browser: "Chrome", os: "Windows", country: "IQ", city: "Baghdad", choices: [12, 47, 85], created_at: new Date().toISOString(), state: "waiting" },
};

function renderPage(): void {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    render(<PairAnswer id={ID} />, { wrapper });
}

beforeEach(() => {
    authedFetch.mockReset();
    rememberComputerOpened.mockReset();
    authedFetch.mockReturnValueOnce(json(200, detail));
});
afterEach(cleanup);

describe("PairAnswer, the phone's answer to a computer's code (A-02)", () => {
    it("names the computer and its city, and asks for the number before yes", async () => {
        renderPage();
        await waitFor(() => expect(screen.getByTestId("pair-ask")).toBeTruthy());
        expect(screen.getByTestId("pair-device").textContent).toBe("pair.devicePlace pair.device Chrome | Windows | بغداد");
        expect(screen.getByText("pair.number.title")).toBeTruthy();
        expect(screen.getAllByTestId("pair-choice").map((b) => b.textContent)).toEqual(["12", "47", "85"]);
        // The warning shows inside Iraq too.
        expect(screen.getByText("pair.warn")).toBeTruthy();
        expect((screen.getByTestId("pair-yes") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("pair-no").textContent).toBe("pair.no");
    });

    it("sends yes with the picked number", async () => {
        renderPage();
        await waitFor(() => expect(screen.getByTestId("pair-ask")).toBeTruthy());
        fireEvent.click(screen.getByText("47"));
        expect(screen.getByText("47").getAttribute("aria-pressed")).toBe("true");
        authedFetch.mockReturnValueOnce(json(200, { success: true, data: { answer: "yes" } }));
        fireEvent.click(screen.getByTestId("pair-yes"));
        await waitFor(() => expect(screen.getByTestId("pair-opened")).toBeTruthy());
        expect(JSON.parse(String((authedFetch.mock.calls[1][1] as RequestInit).body))).toEqual({ answer: "yes", number: 47 });
        expect(rememberComputerOpened).toHaveBeenCalled();
    });

    it("a wrong number ends on its own screen, with nothing opened", async () => {
        renderPage();
        await waitFor(() => expect(screen.getByTestId("pair-ask")).toBeTruthy());
        fireEvent.click(screen.getByText("12"));
        authedFetch.mockReturnValueOnce(json(200, { success: true, data: { answer: "wrong_number" } }));
        fireEvent.click(screen.getByTestId("pair-yes"));
        await waitFor(() => expect(screen.getByTestId("pair-wrong-number")).toBeTruthy());
        expect(screen.getByText("pair.wrong.title")).toBeTruthy();
        expect(rememberComputerOpened).not.toHaveBeenCalled();
    });

    it("«مو آني» sends no without a number", async () => {
        renderPage();
        await waitFor(() => expect(screen.getByTestId("pair-ask")).toBeTruthy());
        authedFetch.mockReturnValueOnce(json(200, { success: true, data: { answer: "no" } }));
        fireEvent.click(screen.getByTestId("pair-no"));
        await waitFor(() => expect(screen.getByTestId("pair-closed")).toBeTruthy());
        expect(JSON.parse(String((authedFetch.mock.calls[1][1] as RequestInit).body))).toEqual({ answer: "no" });
    });
});
