// The feed's team lines (Fermi C15): who joined and whose role changed, in
// Iraqi Arabic, under the member's own name and the role's own label.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { translations } from "@/lib/i18n";
import { buildFeedSections } from "@/lib/notification-feed-sections";

const language = {
    language: "ar" as const,
    setLanguage: () => {},
    t: (key: string, fallback?: unknown, vars?: Record<string, string | number>) => {
        const values = typeof fallback === "object" && fallback !== null ? (fallback as Record<string, string | number>) : vars;
        const template = translations.ar[key] ?? (typeof fallback === "string" ? fallback : key);
        return values ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`)) : template;
    },
};

vi.mock("@/components/providers/language-provider", () => ({
    LanguageContext: { Provider: ({ children }: { children: unknown }) => children },
    useLanguage: () => language,
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => language }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({
    useFinancialVisibility: () => ({ revealed: true, canReveal: true, toggle: () => {} }),
}));

import { NotificationFeedList } from "./notification-feed-list";
import { notificationKind } from "@/lib/notification-kinds";

const NOW = new Date("2026-11-29T12:00:00");

/** A test line with the kind and order fields the feed adds (lib/notification-kinds.ts). */
const withKind = (n: Omit<FeedNotification, "kind" | "order"> & Partial<Pick<FeedNotification, "kind" | "order">>): FeedNotification => ({
    ...n,
    kind: n.kind ?? notificationKind(n.type, n.category),
    order: n.order ?? null,
});

const teamLine = (type: string, over: Partial<FeedNotification>): FeedNotification => withKind({
    id: `${type}-${Math.random()}`,
    type,
    category: "team",
    actor_name: "علي",
    actor_avatar: null,
    entity_type: "user",
    entity_id: "21000000-0000-4000-8000-000000000002",
    entity_label: null,
    payload: {},
    priority: "normal",
    group_key: `member:${Math.random()}`,
    created_at: NOW.toISOString(),
    is_read: false,
    ...over,
});

function show(items: FeedNotification[]) {
    render(
        <NotificationFeedList
            sections={buildFeedSections(items, NOW)}
            unreadBoundary={null}
            openingId={null}
            onOpen={() => {}}
            onMarkRead={() => {}}
            onDismiss={() => {}}
            onMute={() => {}}
        />,
    );
}

afterEach(cleanup);

describe("Team lines in the feed", () => {
    it("says who joined, in Iraqi Arabic, and who added them", () => {
        show([teamLine("team.member_joined", { entity_label: "سارة", payload: { role: "employee" } })]);
        expect(screen.getByText("سارة انضم للفريق")).toBeTruthy();
        expect(screen.getByText("علي")).toBeTruthy();
        expect(screen.queryByText(/إلى الفريق/)).toBeNull();
    });

    it("says a teammate joined when the member has no name", () => {
        show([teamLine("team.member_joined", { entity_label: null, payload: { role: "viewer" } })]);
        expect(screen.getByText("زميل جديد انضم للفريق")).toBeTruthy();
        cleanup();
        show([teamLine("team.member_joined", { entity_label: "  ", payload: { role: "viewer" } })]);
        expect(screen.getByText("زميل جديد انضم للفريق")).toBeTruthy();
    });

    it("names the new role by its label, not its code", () => {
        show([teamLine("team.role_changed", {
            entity_label: "سارة",
            priority: "high",
            payload: { old_role: "employee", new_role: "viewer" },
        })]);
        expect(screen.getByText("دور سارة صار مشاهد")).toBeTruthy();
        expect(screen.queryByText(/viewer/)).toBeNull();
    });

    it("says whose role changed even without a name", () => {
        show([teamLine("team.role_changed", { entity_label: null, payload: { old_role: "viewer", new_role: "admin" } })]);
        expect(screen.getByText("دور واحد من الفريق صار مسؤول")).toBeTruthy();
    });
});
