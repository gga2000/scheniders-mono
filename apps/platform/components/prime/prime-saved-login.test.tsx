// The saved Prime app sign-in: the password opens only after "Confirm it's
// you" (security review round 3, S-02), with the proof in a header.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const authedFetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "ltr" }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (input: string, init?: RequestInit) => authedFetch(input, init) }));
vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ purpose, onProven, onClose }: { purpose: string; onProven: (token: string) => void; onClose: () => void }) => (
        <div data-testid="step-up-dialog" data-purpose={purpose}>
            <button type="button" onClick={() => onProven("tok")}>prove</button>
            <button type="button" onClick={onClose}>later</button>
        </div>
    ),
}));

import { PrimeSavedLogin } from "./prime-saved-login";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The login answer, then whatever the reveals answer, in order. */
function answers(...reveals: Response[]) {
    authedFetch.mockImplementation(async (input) => {
        if (input === "/api/prime/saved-login") return json(200, { success: true, saved: { loginId: "sara_shop" }, canReveal: true });
        const next = reveals.shift();
        if (!next) throw new Error(`unexpected call ${input}`);
        return next;
    });
}

function renderLogin() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
        <QueryClientProvider client={client}>
            <PrimeSavedLogin />
        </QueryClientProvider>,
    );
    return { client, ...view };
}

/** Whether the client still holds the password anywhere: a mutation's data or a query's. */
function clientHolds(client: QueryClient, password: string) {
    const kept = [...client.getMutationCache().getAll().map((m) => m.state.data), ...client.getQueryCache().getAll().map((q) => q.state.data)];
    return JSON.stringify(kept).includes(password);
}

const revealCalls = () => authedFetch.mock.calls.filter(([input]) => input.includes("reveal=1"));

describe("PrimeSavedLogin", () => {
    afterEach(() => {
        cleanup();
        authedFetch.mockReset();
    });

    it("asks the owner to confirm it is them, then opens the password with the proof in a header", async () => {
        answers(json(403, { success: false, error: "step_up_required" }), json(200, { success: true, saved: { loginId: "sara_shop", password: "pass-1234" } }));
        renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));

        const dialog = await screen.findByTestId("step-up-dialog");
        expect(dialog.getAttribute("data-purpose")).toBe("primePassword");
        expect(screen.queryByText("pass-1234")).toBeNull();
        expect(new Headers(revealCalls()[0]?.[1]?.headers).get("X-Step-Up-Token")).toBeNull();

        fireEvent.click(screen.getByText("prove"));
        expect(await screen.findByText("pass-1234")).toBeTruthy();
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
        const [url, init] = revealCalls()[1] ?? [];
        expect(url).toBe("/api/prime/saved-login?reveal=1");
        expect(new Headers(init?.headers).get("X-Step-Up-Token")).toBe("tok");

        // Hide drops it from the page; Show asks again.
        fireEvent.click(screen.getByText("prime.link.saved.hide"));
        await waitFor(() => expect(screen.queryByText("pass-1234")).toBeNull());
    });

    it("keeps no copy of the password in the client's caches after Hide", async () => {
        answers(json(200, { success: true, saved: { loginId: "sara_shop", password: "pass-1234" } }));
        const { client } = renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));
        expect(await screen.findByText("pass-1234")).toBeTruthy();
        expect(clientHolds(client, "pass-1234")).toBe(true);

        fireEvent.click(screen.getByText("prime.link.saved.hide"));
        await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0));
        expect(clientHolds(client, "pass-1234")).toBe(false);
    });

    it("keeps no copy of the password once the card goes away while it shows", async () => {
        answers(json(403, { success: false, error: "step_up_required" }), json(200, { success: true, saved: { loginId: "sara_shop", password: "pass-1234" } }));
        const { client, unmount } = renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));
        fireEvent.click(await screen.findByText("prove"));
        expect(await screen.findByText("pass-1234")).toBeTruthy();

        unmount();
        await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0));
        expect(clientHolds(client, "pass-1234")).toBe(false);
    });

    it("opens it straight away when the server needs no proof (a password sign-in moments ago)", async () => {
        answers(json(200, { success: true, saved: { loginId: "sara_shop", password: "pass-1234" } }));
        renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));
        expect(await screen.findByText("pass-1234")).toBeTruthy();
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
    });

    it("closing the dialog leaves the password hidden and asks nothing more", async () => {
        answers(json(403, { success: false, error: "step_up_required" }));
        renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));
        fireEvent.click(await screen.findByText("later"));
        await waitFor(() => expect(screen.queryByTestId("step-up-dialog")).toBeNull());
        expect(screen.getByText("prime.link.saved.show")).toBeTruthy();
        expect(revealCalls()).toHaveLength(1);
    });

    it("says so when the password could not be opened", async () => {
        answers(json(429, { success: false, error: "too many" }));
        renderLogin();
        fireEvent.click(await screen.findByText("prime.link.saved.show"));
        expect(await screen.findByText("prime.link.saved.failed")).toBeTruthy();
        expect(screen.queryByTestId("step-up-dialog")).toBeNull();
    });
});
