import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";

// Plans phase 2, round 5: a plan with fewer seats lists who holds one and
// the shop picks who stops. A person is paused, a waiting invite cancelled.

const db = vi.hoisted(() => ({
    members: [] as unknown[],
    invites: [] as unknown[],
}));
const api = vi.hoisted(() => ({ authedFetch: vi.fn() }));

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "store-1", user: { id: "owner" } }) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: api.authedFetch }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: (table: string) => {
            const rows = table === "tenant_members" ? db.members : db.invites;
            const query = {
                select: () => query,
                eq: () => query,
                gt: () => query,
                then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
            };
            return query;
        },
    },
}));

vi.mock("@/components/auth/step-up-dialog", () => ({
    StepUpDialog: ({ onProven }: { onProven: (token: string) => void }) => (
        <button type="button" data-testid="prove" onClick={() => onProven("tok")}>
            prove
        </button>
    ),
}));

const { PausePeople } = await import("./pause-people");

const profile = (id: string, name: string, active = true) => ({
    user_id: id,
    user_profiles: { id, display_name: name, email: `${id}@shop.iq`, is_active: active },
});

const pauseCalls = () =>
    api.authedFetch.mock.calls.filter(([url]) => url === "/api/team/member-active").map(([, init]) => JSON.parse((init as { body: string }).body) as unknown);

const onDone = vi.fn();
const show = (needed: number) =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <LanguageProvider>
                <PausePeople plan="starter" seatLimit={1} needed={needed} onDone={onDone} />
            </LanguageProvider>
        </QueryClientProvider>,
    );

beforeEach(() => {
    db.members = [profile("owner", "صاحب المتجر"), profile("u-noor", "نور"), profile("u-karrar", "كرار"), profile("u-old", "موقوف", false)];
    db.invites = [{ id: "inv-1", email: null, phone: "07701234567", display_name: null }];
    api.authedFetch.mockReset();
    onDone.mockReset();
});
afterEach(() => {
    cleanup();
    localStorage.removeItem("schneiders_language");
});

describe("PausePeople", () => {
    it("lists who holds a seat: not the one changing the plan, not someone already paused", async () => {
        show(3);
        expect(await screen.findByText("نور")).toBeTruthy();
        expect(screen.getByText("كرار")).toBeTruthy();
        expect(screen.getByText("07701234567")).toBeTruthy();
        expect(screen.getByText("دعوة بالانتظار")).toBeTruthy();
        expect(screen.queryByText("صاحب المتجر")).toBeNull();
        expect(screen.queryByText("موقوف")).toBeNull();
        expect(screen.getByTestId("pause-people").textContent).toContain("البداية إلك انت بس.");
    });

    it("counts down until enough are picked, and no more than needed can be picked", async () => {
        show(2);
        fireEvent.click(await screen.findByText("نور"));
        const confirm = screen.getByTestId("pause-people-confirm") as HTMLButtonElement;
        expect(confirm.textContent).toBe("اختار واحد بعد");
        expect(confirm.disabled).toBe(true);
        fireEvent.click(screen.getByText("07701234567"));
        expect(confirm.textContent).toBe("وقّفهم وكمّل");
        expect(confirm.disabled).toBe(false);
        const karrar = screen.getByText("كرار").closest("button") as HTMLButtonElement;
        expect(karrar.disabled).toBe(true);
    });

    it("pauses the person, cancels the invite, then asks the plan again", async () => {
        api.authedFetch.mockResolvedValue(new Response(null, { status: 200 }));
        show(2);
        fireEvent.click(await screen.findByText("نور"));
        fireEvent.click(screen.getByText("07701234567"));
        fireEvent.click(screen.getByTestId("pause-people-confirm"));
        await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
        expect(pauseCalls()).toEqual([{ tenantId: "store-1", userId: "u-noor", active: false }]);
        expect(api.authedFetch).toHaveBeenCalledWith("/api/team/invite?id=inv-1", { method: "DELETE" });
    });

    it("asks to confirm it is you before pausing an admin, then goes on with the rest", async () => {
        api.authedFetch.mockImplementation(async (url: string, init?: { body?: string }) => {
            const body = init?.body ? (JSON.parse(init.body) as { userId: string; step_up_token?: string }) : null;
            if (url === "/api/team/member-active" && body?.userId === "u-karrar" && !body.step_up_token) {
                return Response.json({ code: "step_up_required" }, { status: 403 });
            }
            return Response.json({ success: true });
        });
        show(3);
        fireEvent.click(await screen.findByText("نور"));
        fireEvent.click(screen.getByText("كرار"));
        fireEvent.click(screen.getByText("07701234567"));
        fireEvent.click(screen.getByTestId("pause-people-confirm"));
        fireEvent.click(await screen.findByTestId("prove"));
        await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
        expect(pauseCalls()).toEqual([
            { tenantId: "store-1", userId: "u-noor", active: false },
            { tenantId: "store-1", userId: "u-karrar", active: false },
            { tenantId: "store-1", userId: "u-karrar", active: false, step_up_token: "tok" },
        ]);
        expect(api.authedFetch).toHaveBeenCalledWith("/api/team/invite?id=inv-1", { method: "DELETE" });
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("says so when a pause fails, and still asks the plan again for the ones that went through", async () => {
        api.authedFetch.mockResolvedValue(Response.json({ success: false, error: "not_changed" }, { status: 403 }));
        show(1);
        fireEvent.click(await screen.findByText("نور"));
        fireEvent.click(screen.getByTestId("pause-people-confirm"));
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toBe("قسم منهم ما توقّفوا. جرّب مرة ثانية.");
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("when fewer can be paused than needed, it says who can make the change", async () => {
        db.members = [profile("owner", "صاحب المتجر"), profile("u-noor", "نور")];
        db.invites = [];
        show(3);
        expect(await screen.findByText("بس صاحب المتجر يكدر يوقّف الباقين. خلّيه هو يسوّي هالتغيير.")).toBeTruthy();
        expect(screen.queryByTestId("pause-people-confirm")).toBeNull();
    });
});
