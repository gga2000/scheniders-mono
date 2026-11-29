import type { Meta, StoryObj } from "@storybook/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/components/providers/language-provider";
import { GuideOpenShop } from "@/components/merchant-guide/guide-open-shop";
import { FOUNDATION_STEPS, type FoundationStep } from "@/lib/merchant-guide/foundation";

/**
 * The basics' last step, once «نشر» is pressed in the store editor: the shop
 * as it opens and one «افتح المحل». It replaces the editor's sheet of tips
 * while a new shop sets up (Ali, 29 Nov).
 *
 * Shown over a stand-in editor at the desktop size Ali works at, with the
 * editor's page list where it really is, so the card docks where it does.
 */
const TENANT_ID = "00000000-0000-4000-8000-000000000001";
const PAGE_LIST = 264;

/** A plain square mark and a product swatch, so the story needs no network. */
const svg = (body: string): string => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`);
const LOGO = svg('<rect width="64" height="64" rx="14" fill="#1f3d2b"/><text x="32" y="42" font-family="Georgia" font-size="30" font-weight="700" text-anchor="middle" fill="#f4e9c8">S</text>');
const PHOTO = svg('<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9c7a8"/><stop offset="1" stop-color="#8a5a2b"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><rect x="24" y="14" width="16" height="36" rx="5" fill="#2b1a0e" opacity="0.8"/>');

const LABELS: Record<FoundationStep, string> = { shop: "اسم المحل واللوگو", product: "أول منتج", open: "افتح المحل" };

function Frame({ fails = false }: { fails?: boolean }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return (
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <div className="relative min-h-screen bg-[#F4F2EE]">
                    <aside className="fixed inset-y-0 left-0 border-r border-neutral-200 bg-white" style={{ width: PAGE_LIST }} />
                    <header className="fixed inset-x-0 top-0 flex h-14 items-center justify-end gap-2 border-b border-neutral-200 bg-white px-4" style={{ marginLeft: PAGE_LIST }}>
                        <span className="inline-flex h-8 items-center rounded-lg bg-neutral-900 px-3.5 text-sm font-semibold text-white">نشر</span>
                    </header>
                    <main className="grid gap-4 p-8 pt-24 opacity-50" style={{ marginLeft: PAGE_LIST }}>
                        <div className="h-64 rounded-2xl bg-white" />
                        <div className="h-24 rounded-2xl bg-white" />
                    </main>
                    <GuideOpenShop
                        tenantId={TENANT_ID}
                        request={{ name: "السدرة", logoUrl: LOGO, publish: async () => !fails }}
                        firstProduct={{ name: "عطر عود ملكي", imageUrl: PHOTO, price: 35000 }}
                        status={{ shop: true, product: true, open: false }}
                        locale="ar"
                        soundOn={false}
                        onToggleSound={() => {}}
                        pillLeft={PAGE_LIST + 24}
                        onBack={() => {}}
                        onOpened={() => {}}
                        track={{
                            labels: true,
                            steps: FOUNDATION_STEPS.map((step) => ({ key: step, label: LABELS[step], state: step === "open" ? "now" : "done" })),
                        }}
                    />
                </div>
            </LanguageProvider>
        </QueryClientProvider>
    );
}

const meta = {
    title: "Merchant guide/Open the shop",
    component: Frame,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** «نشر» pressed on the last step: the shop as it opens, one red button. */
export const Ready: Story = { args: {} };

/** Opening didn't go through: the card says so and the button tries again. */
export const Failed: Story = { args: { fails: true } };
