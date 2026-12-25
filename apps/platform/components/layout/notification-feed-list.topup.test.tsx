// The feed's top-up lines (Fermi B3): an approved receipt says what was added,
// a refused one says why, in our team's words.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { translations } from "@/lib/i18n";
import { buildFeedSections } from "@/lib/notification-feed-sections";

const visibility = { revealed: true, canReveal: true, toggle: () => {} };

const language = {
    language: "ar" as const,
    setLanguage: () => {},
    t: (key: string, fallback?: unknown, vars?: Record<string, string | number>) => {
        const values = typeof fallback === "object" && fallback !== null ? (fallback as Record<string, string | number>) : vars;
        // The provider's plural pick: a numeric count uses <key>.one/.two/.few/.many when the dictionary has it.
        const count = values?.count;
        const form = typeof count !== "number" ? undefined : translations.ar[`${key}.${count === 0 ? "zero" : new Intl.PluralRules("ar").select(count)}`];
        const template = form ?? translations.ar[key] ?? (typeof fallback === "string" ? fallback : key);
        return values ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`)) : template;
    },
};

vi.mock("@/components/providers/language-provider", () => ({
    LanguageContext: { Provider: ({ children }: { children: unknown }) => children },
    useLanguage: () => language,
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => language }));
vi.mock("@/components/providers/financial-visibility-provider", () => ({ useFinancialVisibility: () => visibility }));

import { NotificationFeedList } from "./notification-feed-list";
import { notificationKind } from "@/lib/notification-kinds";

const NOW = new Date("2026-11-04T12:00:00");

/** A test line with the kind and order fields the feed adds (lib/notification-kinds.ts). */
const withKind = (n: Omit<FeedNotification, "kind" | "order"> & Partial<Pick<FeedNotification, "kind" | "order">>): FeedNotification => ({
    ...n,
    kind: n.kind ?? notificationKind(n.type, n.category),
    order: n.order ?? null,
});

const notice = (type: string, payload: Record<string, unknown>, over: Partial<FeedNotification> = {}): FeedNotification => withKind({
    id: `${type}-${Math.random()}`,
    type,
    category: "finance",
    actor_name: null,
    actor_avatar: null,
    entity_type: null,
    entity_id: null,
    entity_label: null,
    payload,
    priority: "normal",
    group_key: `${type}:${Math.random()}`,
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

afterEach(() => {
    cleanup();
    visibility.revealed = true;
});

describe("Top-up lines in the feed", () => {
    it("says what was added to the wallet", () => {
        show([notice("wallet.topup_approved", { amount: 9000, asked: 10000, receipt_no: 3 })]);
        expect(screen.getByText(/^انضاف \u20679,000 د.ع\u2069 لمحفظتك$/)).toBeTruthy();
    });

    it("gives our team's reason for a refusal and asks for the receipt again", () => {
        show([notice("wallet.topup_rejected", { amount: 10000, reason: "الوصل مقطوع" })]);
        expect(screen.getByText(/^شحن \u206710,000 د.ع\u2069 انرفض: الوصل مقطوع\. دز الوصل مرة ثانية$/)).toBeTruthy();
    });

    it("says money added to the wallet was taken back out, and why", () => {
        show([notice("wallet.topup_rejected", { amount: 25000, reason: "التحويل ما وصل", taken_back: true })]);
        expect(screen.getByText(/^سحبنا \u206725,000 د.ع\u2069 من محفظتك بعد ما ضفناها: التحويل ما وصل$/)).toBeTruthy();
    });

    it("keeps the old line for a refusal sent before reasons existed", () => {
        show([notice("wallet.topup_rejected", { amount: 10000 })]);
        expect(screen.getByText(/^شحن \u206710,000 د.ع\u2069 انرفض\. تأكد من الوصل ودزّه مرة ثانية$/)).toBeTruthy();
    });
});

// The wallet and the renewal (Fermi B3 part 2): calm lines that say how long
// the wallet lasts, and what the next month takes.
describe("Wallet and renewal lines in the feed", () => {
    it("says about how many days of the shop's own spend the wallet holds", () => {
        show([notice("finance.wallet_low", { balance: 1800, daily: 900, days: 2 })]);
        expect(screen.getByText("رصيدك يكفي تقريباً يومين")).toBeTruthy();
        cleanup();
        show([notice("finance.wallet_low", { balance: 500, daily: 900, days: 0 })]);
        expect(screen.getByText("رصيدك يكفي أقل من يوم")).toBeTruthy();
    });

    it("keeps a plain line for a low-wallet row from before the days were known", () => {
        show([notice("finance.wallet_low", { balance: 4000, threshold: 5000 })]);
        expect(screen.getByText("رصيد المحفظة قليل")).toBeTruthy();
    });

    it("an empty wallet says WhatsApp messages wait, not that orders stop", () => {
        show([notice("finance.wallet_empty", { balance: 0, daily: 900, days: 0 })]);
        expect(screen.getByText("خلص رصيد المحفظة. رسائل واتساب تنتظر لحد ما تشحن")).toBeTruthy();
        expect(screen.queryByText(/ستتوقف الطلبات/)).toBeNull();
    });

    it("a renewal the wallet cannot cover says the date, the price and what to top up", () => {
        show([notice("billing.renewal_soon", { due_at: "2026-11-19T12:00:00Z", plan: "starter", price: 9000, balance: 3000, short: 6000 })]);
        expect(screen.getByText(/^باقتك تتجدد 19 .+ 2026 وسعرها \u20679,000 د.ع\u2069\. اشحن \u20676,000 د.ع\u2069 حتى يبقى متجرك شغّال$/)).toBeTruthy();
    });

    it("a renewal the wallet covers says what will be taken from it", () => {
        show([notice("billing.renewal_soon", { due_at: "2026-11-19T12:00:00Z", plan: "starter", price: 9000, balance: 20000, short: 0 })]);
        expect(screen.getByText(/^باقتك تتجدد 19 .+ 2026، وينخصم \u20679,000 د.ع\u2069 من محفظتك$/)).toBeTruthy();
    });

    it("hides the amounts while money is hidden", () => {
        visibility.revealed = false;
        show([notice("billing.renewal_soon", { due_at: "2026-11-19T12:00:00Z", price: 9000, balance: 3000, short: 6000 })]);
        expect(screen.queryByText(/9,000|6,000/)).toBeNull();
    });
});
