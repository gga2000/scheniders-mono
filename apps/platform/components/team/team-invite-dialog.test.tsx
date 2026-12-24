import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MouseEvent, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";

// The invite on /team (new-merchant test C9): the same invite card as
// Settings › Team, in a dialog, calling the same server route.

const db = vi.hoisted(() => ({
    seats: { limit: 5, used: 2 } as { limit: number | null; used: number } | null,
    from: vi.fn(),
    rpc: vi.fn(),
}));
const api = vi.hoisted(() => ({ authedFetch: vi.fn() }));
const shop = vi.hoisted(() => ({ tenant: null as null | { plan: string; status: string; is_demo: boolean } }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("next/link", () => ({
    default: ({ href, children, className, onClick }: {
        href: string;
        children: ReactNode;
        className?: string;
        onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
    }) => (
        <a
            href={href}
            className={className}
            onClick={(event) => {
                event.preventDefault();
                onClick?.(event);
            }}
        >
            {children}
        </a>
    ),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "store-1" }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: shop.tenant }) }));
vi.mock("@/hooks/use-billing", () => ({
    usePlanLimitsList: () => ({
        data: [
            { plan: "starter", max_team_members: 1 },
            { plan: "growth", max_team_members: 3 },
            { plan: "professional", max_team_members: 8 },
        ],
    }),
}));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: api.authedFetch }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: (table: string) => {
            db.from(table);
            const query = {
                select: () => query,
                eq: () => query,
                order: () => Promise.resolve({ data: [], error: null }),
            };
            return query;
        },
        rpc: (fn: string, args: unknown) => {
            db.rpc(fn, args);
            return Promise.resolve({ data: db.seats, error: null });
        },
    },
}));

const { TeamInviteDialog } = await import("./team-invite-dialog");

const handlers = { onClose: vi.fn(), onMembersChanged: vi.fn() };

const renderDialog = () =>
    render(
        <LanguageProvider>
            <TeamInviteDialog onClose={handlers.onClose} onMembersChanged={handlers.onMembersChanged} memberCount={2} />
        </LanguageProvider>,
    );

const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
    db.seats = { limit: 5, used: 2 };
    shop.tenant = null;
    db.from.mockReset();
    db.rpc.mockReset();
    api.authedFetch.mockReset();
    toasts.success.mockReset();
    toasts.error.mockReset();
    handlers.onClose.mockReset();
    handlers.onMembersChanged.mockReset();
});
afterEach(() => {
    cleanup();
    localStorage.removeItem("schneiders_language");
});

describe("TeamInviteDialog", () => {
    it("opens the invite Settings › Team has: WhatsApp or email, and the plan's seats", async () => {
        renderDialog();

        const dialog = screen.getByTestId("team-invite-dialog");
        // One title: the card's own heading is left out inside the dialog.
        expect(screen.getAllByText("دعوة عضو للفريق")).toHaveLength(1);
        expect(screen.getByText(/دز رابط انضمام على واتساب أو بالإيميل/)).toBeTruthy();
        expect(screen.getByRole("tab", { name: "رقم واتساب" }).getAttribute("aria-selected")).toBe("true");
        expect(screen.getByRole("tab", { name: "البريد" })).toBeTruthy();
        expect(await screen.findByText("الأماكن المستعملة: 2 من 5")).toBeTruthy();
        expect(dialog.textContent).toContain("الأماكن المستعملة: 2 من 5");
        expect(db.from).toHaveBeenCalledWith("team_invites");
        expect(db.rpc).toHaveBeenCalledWith("team_seats", { _tenant_id: "store-1" });
    });

    it("makes the join link through the same route as Settings, which checks the caller and the seats", async () => {
        api.authedFetch.mockResolvedValue(
            reply({
                invite: { id: "inv-1", email: null, phone: "07701234567", role: "employee", display_name: null, status: "pending", created_at: "2026-11-29T08:00:00Z", expires_at: "2026-12-06T08:00:00Z" },
                link: "https://app.example/join/token-1",
                whatsappUrl: "https://wa.me/9647701234567",
            }),
        );
        renderDialog();

        fireEvent.change(screen.getByPlaceholderText("0770 123 4567"), { target: { value: "07701234567" } });
        fireEvent.click(screen.getByRole("button", { name: "إنشاء رابط الانضمام" }));

        expect(await screen.findByText("https://app.example/join/token-1")).toBeTruthy();
        expect(api.authedFetch).toHaveBeenCalledWith("/api/team/invite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone: "07701234567", role: "employee" }),
        });
        expect(screen.getByRole("link", { name: "دز بواتساب" }).getAttribute("href")).toBe("https://wa.me/9647701234567");
    });

    it("a member who comes back (an old invite) refreshes the roster behind it", async () => {
        api.authedFetch.mockResolvedValue(reply({ reactivated: true }));
        renderDialog();

        fireEvent.click(screen.getByRole("tab", { name: "البريد" }));
        fireEvent.change(screen.getByPlaceholderText("teammate@gmail.com"), { target: { value: "huda@example.com" } });
        fireEvent.click(screen.getByRole("button", { name: "إرسال الدعوة" }));

        await waitFor(() => expect(handlers.onMembersChanged).toHaveBeenCalledTimes(1));
        expect(toasts.success).toHaveBeenCalled();
    });

    it("a full team is told so, with the way to more seats, and cannot send", async () => {
        db.seats = { limit: 3, used: 3 };
        renderDialog();

        expect(await screen.findByText(/فريقك مليان بهاي الباقة/)).toBeTruthy();
        fireEvent.change(screen.getByPlaceholderText("0770 123 4567"), { target: { value: "07701234567" } });
        expect(screen.getByRole("button", { name: "إنشاء رابط الانضمام" }).hasAttribute("disabled")).toBe(true);
        expect(screen.getByRole("link", { name: "الباقات" }).getAttribute("href")).toBe("/settings?section=billing");
    });

    it("a full team on Start names Team and its people, and opens that plan", async () => {
        shop.tenant = { plan: "starter", status: "active", is_demo: false };
        db.seats = { limit: 1, used: 1 };
        renderDialog();

        expect(await screen.findByText("باقة البداية لشخص واحد. حتى تضيف موظف، انتقل لباقة الفريق: بيها 3 أشخاص.")).toBeTruthy();
        expect(screen.getByRole("link", { name: "انتقل للفريق" }).getAttribute("href")).toBe("/settings?section=billing&choose=growth");
    });

    it("a full team on Team names Business and its people: no extra seat is sold on Team", async () => {
        shop.tenant = { plan: "growth", status: "active", is_demo: false };
        db.seats = { limit: 3, used: 3 };
        renderDialog();

        expect(await screen.findByText("باقة الفريق بيها 3 أشخاص. حتى تضيف أكثر، انتقل لباقة الأعمال: بيها 8 أشخاص.")).toBeTruthy();
        expect(screen.getByRole("link", { name: "انتقل للأعمال" }).getAttribute("href")).toBe("/settings?section=billing&choose=professional");
    });

    it("points to Settings › Team for roles, and closes on the way there", () => {
        renderDialog();

        const link = screen.getByRole("link", { name: "الأدوار والصلاحيات: الإعدادات › الفريق" });
        expect(link.getAttribute("href")).toBe("/settings?section=team&focus=team-members");
        fireEvent.click(link);
        expect(handlers.onClose).toHaveBeenCalledTimes(1);
    });

    it("closes from its close button", () => {
        renderDialog();
        fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
        expect(handlers.onClose).toHaveBeenCalledTimes(1);
    });

    it("reads in English too", async () => {
        localStorage.setItem("schneiders_language", "en");
        renderDialog();

        await waitFor(() => expect(screen.getByText("Invite a teammate")).toBeTruthy());
        expect(screen.getByRole("tab", { name: "WhatsApp number" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Roles and permissions: Settings › Team" })).toBeTruthy();
        expect(await screen.findByText("2 of 5 seats used")).toBeTruthy();
    });
});
