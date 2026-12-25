import type { Meta, StoryObj } from "@storybook/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelperPanel } from "@/components/helper/helper-panel";
import { LanguageProvider } from "@/components/providers/language-provider";
import { useAuth } from "@/hooks/use-auth";
import type { HelperCard } from "@/lib/helper/protocol";
import { useHelperStore, type HelperCardState, type HelperLine } from "@/store/use-helper-store";

/** Fermi's helper with made-up answers: every kind of card, and a change before and after the tap. */

const answer = (id: string, text: string, cards: HelperCard[] = [], over: Partial<Extract<HelperLine, { from: "helper" }>> = {}): HelperLine => ({
    id, from: "helper", text, cards, error: null, writing: false, ...over,
});
const mine = (id: string, text: string): HelperLine => ({ id, from: "me", text });
const P = "11111111-1111-4111-8111-111111111111";

const numbers: HelperCard = {
    kind: "numbers",
    period: { from: "2026-12-01", to: "2026-12-24" },
    before: { from: "2026-11-01", to: "2026-11-24" },
    untilNow: true,
    now: { orders: 412, delivered: 291, rejected: 38, rate: 88, revenue: 9_840_000 },
    then: { orders: 365, delivered: 249, rejected: 47, rate: 84, revenue: 8_215_000 },
};
const waiting: HelperCard = {
    kind: "waiting",
    rows: [
        { what: "confirm", count: 7, href: "/orders" },
        { what: "send", count: 12, href: "/orders" },
        { what: "late", count: 3, href: "/orders" },
        { what: "returns", count: 0, href: "/returns" },
        { what: "stock", count: 4, href: "/products" },
    ],
};
const orders: HelperCard = {
    kind: "orders",
    total: 11,
    atLeast: false,
    rows: [
        { id: "1", number: "4261223018", customer: "زينب كريم", status: "in_transit" },
        { id: "2", number: "4261222007", customer: "حسين علي", status: "delivered" },
        { id: "3", number: "4261219031", customer: "مريم صالح", status: "rejected" },
    ],
};
const stock: HelperCard = {
    kind: "stock",
    total: 9,
    rows: [
        { name: "Envoy 100ml", available: -1, soldBy: null, low: true, href: "/products" },
        { name: "عطر Fusion - حجم 50 مل", available: 3, soldBy: null, low: true, href: "/products" },
        { name: "Perseviron", available: 26, soldBy: null, low: false, href: "/products" },
    ],
};
const priceChange: HelperCard = {
    kind: "change", token: "price", expiresAt: 0,
    change: { kind: "price", productId: P, variantId: null, name: "Envoy 100ml", from: 34_750, to: 14_750, website: { from: 29_750, to: 29_750 }, ownSizes: 0, followedProduct: false },
};
const stockChange: HelperCard = {
    kind: "change", token: "stock", expiresAt: 0,
    change: { kind: "stock", productId: P, variantId: null, name: "عطر Fusion", from: 3, to: 23, held: 2, reason: "received" },
};
const expense: HelperCard = {
    kind: "change", token: "expense", expiresAt: 0,
    change: { kind: "expense", date: "2026-12-24", category: "shipping", amount: 25_000, description: "فاتورة المندوب" },
};

function Demo({ lines = [], cardStates = {}, dark = false }: { lines?: HelperLine[]; cardStates?: Record<string, HelperCardState>; dark?: boolean }) {
    const { user, tenantId } = useAuth();
    const owner = user && tenantId ? `${user.id}:${tenantId}` : null;
    if (!useHelperStore.getState().isOpen) useHelperStore.setState({ isOpen: true, owner, lines, cardStates });
    return (
        <QueryClientProvider client={new QueryClient()}>
            <LanguageProvider>
                <div className={dark ? "dark" : ""}>
                    <HelperPanel status={{ on: true, used: 42, limit: 300 }} />
                </div>
            </LanguageProvider>
        </QueryClientProvider>
    );
}

const meta = { title: "Helper/Panel", component: Demo, parameters: { layout: "fullscreen" } } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Numbers: Story = {
    args: {
        lines: [
            mine("1", "شلون هذا الشهر مقابل الشهر اللي فات؟"),
            answer("2", "هذا الشهر 412 طلب، أكثر بـ 47 من نفس الأيام بالشهر اللي فات. ونسبة التوصيل صعدت من 84% لـ 88%.", [numbers]),
            mine("3", "شنو عليّ هسه؟"),
            answer("4", "ابدي بـ 7 طلبات جديدة تنتظر تأكيد، وبعدها 12 مؤكدة ما طلعت.", [waiting]),
        ],
    },
};
export const Lists: Story = {
    args: {
        lines: [
            mine("1", "وين طلبات البصرة؟"),
            answer("2", "لقيت 11 طلب، هاي آخرها.", [orders]),
            mine("3", "شنو راح يخلص؟"),
            answer("4", "Envoy خلص، وباقي 3 من Fusion.", [stock]),
        ],
    },
};
export const Changes: Story = {
    args: {
        lines: [
            mine("1", "وصلت 20 قطعة Fusion"),
            answer("2", "البطاقة تزيد Fusion من 3 لـ 23.", [stockChange]),
            mine("3", "خلي Envoy بـ 14750"),
            answer("4", "البطاقة تنزّل السعر لـ 14,750. سعر الموقع يبقى 29,750.", [priceChange]),
            mine("5", "سجل 25 ألف للمندوب"),
            answer("6", "البطاقة تسجّل مصروف 25,000 د.ع.", [expense]),
        ],
        cardStates: { stock: { step: "done", undo: "x" } },
    },
};
/** The panel is the same black in both. This one is here to catch the dark app's old rules repainting it. */
export const Dark: Story = { args: { ...Numbers.args, dark: true } };
export const Waiting: Story = {
    args: {
        lines: [
            mine("1", "How do I print labels?"),
            answer("2", "On the Dispatch desk, pick the orders and print them in one batch.", [
                { kind: "page", title: { ar: "شلون أطبع ملصقات الشحن؟", en: "How do I print shipping labels?" }, href: "/printing" },
            ]),
            mine("3", "وهسه؟"),
            answer("4", "", [], { error: "limit" }),
            mine("5", "شلون شغل اليوم؟"),
            answer("6", "", [], { writing: true }),
        ],
    },
};
