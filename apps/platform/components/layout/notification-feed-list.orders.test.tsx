// The feed's order lines (round 2): whose order it is first, then exactly
// what happened to it, and where it stands now.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FeedNotification, FeedOrder } from "@/hooks/use-notification-feed";
import { translations } from "@/lib/i18n";
import { buildFeedSections } from "@/lib/notification-feed-sections";

const visibility = { revealed: true, canReveal: true, toggle: () => {} };

const language = {
    language: "ar" as const,
    setLanguage: () => {},
    t: (key: string, fallback?: unknown, vars?: Record<string, string | number>) => {
        const values = typeof fallback === "object" && fallback !== null ? (fallback as Record<string, string | number>) : vars;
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

const NOW = new Date("2026-12-07T12:00:00");

const order = (over: Partial<FeedOrder> = {}): FeedOrder => ({
    customer: "سارة كريم",
    city: "الحلة",
    total: 36750,
    item: "فيوجن",
    qty: 1,
    lines: 1,
    image: "https://example.test/fusion.jpg",
    source: "storefront",
    status: "new",
    edit: null,
    ...over,
});

let seq = 0;
const line = (type: string, over: Partial<FeedNotification> = {}): FeedNotification => {
    seq += 1;
    const n: Omit<FeedNotification, "kind"> = {
        id: `n${seq}`,
        type,
        category: "orders",
        actor_name: "karrar",
        actor_avatar: null,
        entity_type: "order",
        entity_id: `o${seq}`,
        entity_label: `#42612070${String(seq).padStart(2, "0")}`,
        payload: {},
        priority: "normal",
        group_key: `order:o${seq}`,
        created_at: new Date(NOW.getTime() - seq * 60_000).toISOString(),
        is_read: false,
        order: order(),
        ...over,
    };
    return { ...n, kind: notificationKind(n.type, n.category) };
};

function show(items: FeedNotification[]) {
    return render(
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

const rowOf = (container: HTMLElement, id: string) => {
    const row = container.querySelector<HTMLElement>(`[data-group-key='${id}']`);
    if (!row) throw new Error(`no row ${id}`);
    return row;
};

/** A status line's row is keyed by its hour, not its id: find it by the customer it names. */
const rowNaming = (customer: string) => {
    const row = screen.getByText(customer).closest<HTMLElement>("[data-group-key]");
    if (!row) throw new Error(`no row for ${customer}`);
    return row;
};

afterEach(cleanup);

describe("order lines in the feed", () => {
    it("names the customer and city first, then the move, and where the order is now", () => {
        const moved = line("order.status_changed", {
            id: "moved",
            payload: { old_status: "contacted", new_status: "cancelled" },
            order: order({ status: "confirmed" }),
        });
        const still = line("order.status_changed", {
            id: "still",
            payload: { old_status: "new", new_status: "contacted" },
            order: order({ customer: "علي حسين", city: "بغداد", status: "contacted" }),
        });
        const { container } = show([moved, still]);

        const first = rowNaming("سارة كريم");
        expect(first.textContent).toContain("سارة كريم · الحلة");
        expect(first.querySelector("[data-status='contacted']")).toBeTruthy();
        expect(first.querySelector("[data-status='cancelled']")).toBeTruthy();
        expect(first.querySelector("[data-now='confirmed']")?.textContent).toContain("هسه:");
        expect(first.textContent).toContain("فيوجن ×1");
        expect(first.textContent).toContain("36,750");
        expect(first.querySelector("[data-order-number]")?.textContent).toBe(moved.entity_label);
        // The photo carries the line's kind.
        expect(first.querySelector("img")?.getAttribute("src")).toBe("https://example.test/fusion.jpg");
        expect(first.querySelector("[data-badge]")).toBeTruthy();

        // Still where the line left it: no «هسه».
        expect(rowNaming("علي حسين").querySelector("[data-now]")).toBeNull();
        // The old generic sentence is gone from order lines.
        expect(container.textContent).not.toContain("تغيّرت حالة الطلب");
    });

    it("says exactly what a teammate changed, most telling first, and counts the rest", () => {
        const edited = line("order.updated", {
            id: "edited",
            order: order({
                customer: "علي حسين",
                city: "بغداد",
                edit: {
                    by: "karrar",
                    fields: [
                        { f: "notes", old: null, new: "اتصل بعد العصر" },
                        { f: "address", old: "قرب المركز", new: "حي حطين - قرب المركز" },
                        { f: "price", old: 118250, new: 81500 },
                        { f: "items", old: "فيوجن، ويفر", new: "فيوجن" },
                    ],
                },
            }),
        });
        const { container } = show([edited]);
        const row = rowOf(container, "edited");
        expect(row.textContent).toContain("علي حسين · بغداد");
        expect(row.querySelector("[data-change='removed']")?.textContent).toBe("شال ويفر");
        const price = row.querySelector("[data-change='price']");
        expect(price?.textContent).toContain("المبلغ");
        expect(price?.textContent).toContain("118,250");
        expect(price?.textContent).toContain("81,500");
        expect(row.querySelector("[data-change='address']")?.textContent).toContain("حي حطين - قرب المركز");
        // The fourth change only counts.
        expect(row.querySelector("[data-change='notes']")).toBeNull();
        expect(row.textContent).toContain("+1 تغيير");
        expect(row.textContent).toContain("karrar");
        expect(row.textContent).not.toContain("تحدّث");
    });

    it("tells the shopper's after-order add-on apart, signed by the customer", () => {
        const offer = line("order.updated", {
            id: "offer",
            actor_name: "Automation",
            order: order({
                customer: "مصطفى جاسم",
                city: "البصرة",
                edit: {
                    by: "Storefront",
                    fields: [
                        { f: "items", old: "بيرسيفيرون", new: "بيرسيفيرون، انفوي" },
                        { f: "price", old: 73500, new: 92500 },
                    ],
                },
            }),
        });
        const { container } = show([offer]);
        const row = rowOf(container, "offer");
        expect(row.querySelector("[data-offer]")?.textContent).toBe("الزبون ضاف انفوي من عرض بعد الطلب");
        expect(row.textContent).toContain("19,000");
        expect(row.textContent).toContain("الزبون · المتجر");
        expect(row.textContent).not.toContain("تلقائي");
    });

    it("falls back to a plain «تعدّل الطلب» when the edit has no history", () => {
        const { container } = show([line("order.updated", { id: "bare" })]);
        expect(rowOf(container, "bare").textContent).toContain("تعدّل الطلب");
    });

    it("says a Prime parcel's news under the customer, in short words", () => {
        const { container } = show([
            line("prime.cancelled", {
                id: "prime",
                category: "delivery",
                actor_name: "Prime",
                payload: { customer: "نصير عباس" },
                order: order({ customer: "نصير عباس", city: "الكوت", item: "بيرسيفيرون", total: 44750 }),
            }),
        ]);
        const row = rowOf(container, "prime");
        expect(row.textContent).toContain("نصير عباس · الكوت");
        expect(row.textContent).toContain("برايم ألغت الطرد");
        expect(row.textContent).toContain("بيرسيفيرون ×1");
    });

    it("keeps the old sentence for a reader who can't see orders (no order details)", () => {
        const { container } = show([
            line("order.status_changed", {
                id: "masked",
                payload: { old_status: "new", new_status: "contacted" },
                order: null,
            }),
        ]);
        const row = container.querySelector<HTMLElement>("[data-group-key]");
        if (!row) throw new Error("no row");
        expect(row.querySelector("[data-status='contacted']")).toBeTruthy();
        expect(row.querySelector("[data-now]")).toBeNull();
        expect(row.querySelector("[data-order-number]")).toBeNull();
    });

    it("lists who each order in a folded hour is, with where it is now", () => {
        const a = line("order.status_changed", {
            id: "h1",
            actor_name: "Automation",
            payload: { old_status: "new", new_status: "contacted" },
            order: order({ customer: "زينب علي", city: "النجف", status: "confirmed" }),
        });
        const b = line("order.status_changed", {
            id: "h2",
            actor_name: "Automation",
            payload: { old_status: "new", new_status: "contacted" },
            order: order({ customer: "حسن كاظم", city: "ديالى", status: "contacted" }),
        });
        const { container } = show([a, b]);
        const group = container.querySelector<HTMLElement>("[data-status-hour]");
        const toggle = group?.querySelector("button[aria-expanded]");
        if (!group || !toggle) throw new Error("no folded hour");
        fireEvent.click(toggle);
        expect(screen.getByText("زينب علي")).toBeTruthy();
        expect(screen.getByText("حسن كاظم")).toBeTruthy();
        expect(group.querySelectorAll("[data-now]")).toHaveLength(1);
        expect(group.querySelector("[data-now='confirmed']")).toBeTruthy();
    });
});
