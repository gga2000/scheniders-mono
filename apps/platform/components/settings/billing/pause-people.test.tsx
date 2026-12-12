import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";

// Plans phase 2, round 5: a plan with fewer seats lists who holds one and
// the shop picks who stops. A person is paused, a waiting invite cancelled.

const db = vi.hoisted(() => ({
    members: [] as unknown[],
    invites: [] as unknown[],
    rpcError: null as null | { message: string },
    rpc: vi.fn(),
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
        rpc: (fn: string, args: unknown) => {
            db.rpc(fn, args);
            return Promise.resolve({ data: null, error: db.rpcError });
        },
    },
}));

const { PausePeople } = await import("./pause-people");

const profile = (id: string, name: string, active = true) => ({
    user_id: id,
    user_profiles: { id, display_name: name, email: `${id}@shop.iq`, is_active: active },
});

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
    db.rpcError = null;
    db.rpc.mockReset();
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
        expect(db.rpc).toHaveBeenCalledWith("set_team_member_active", { p_user_id: "u-noor", p_is_active: false });
        expect(api.authedFetch).toHaveBeenCalledWith("/api/team/invite?id=inv-1", { method: "DELETE" });
    });

    it("says so when a pause fails, and still asks the plan again for the ones that went through", async () => {
        db.rpcError = { message: "denied" };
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
