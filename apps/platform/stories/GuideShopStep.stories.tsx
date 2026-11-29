import type { Meta, StoryObj } from "@storybook/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StoreConfigV2 } from "@scheniders/shared";
import { LanguageProvider } from "@/components/providers/language-provider";
import { GuideShopStep } from "@/components/merchant-guide/guide-shop-step";
import { FOUNDATION_STEPS, type FoundationStep } from "@/lib/merchant-guide/foundation";

/**
 * The basics' first step, done on the guide card: the shop's name and logo,
 * with a small picture of the shop's top bar. It used to send a new merchant
 * to «المتجر», which opens the store picker for a brand-new shop, and the
 * guide is hidden there (Ali, 29 Nov).
 *
 * Shown over a stand-in page at the desktop size Ali works at, with the
 * sidebar where the app keeps it, so the card docks where it really does.
 */
const TENANT_ID = "00000000-0000-4000-8000-000000000001";
const SIDEBAR = 256;

/** A plain square mark, so the story needs no network. */
const LOGO =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f3d2b"/><text x="32" y="42" font-family="Georgia" font-size="30" font-weight="700" text-anchor="middle" fill="#f4e9c8">S</text></svg>',
    );

const config = (logo?: string): StoreConfigV2 =>
    ({ brand_kit: { identity: { name: "السدرة", ...(logo ? { logo_url: logo } : {}) } } }) as unknown as StoreConfigV2;

const LABELS: Record<FoundationStep, string> = { shop: "اسم المحل واللوگو", product: "أول منتج", open: "افتح المحل" };

function Frame({ working, logoLater = false, done = false }: { working: StoreConfigV2; logoLater?: boolean; done?: boolean }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const status = { shop: done, product: false, open: false };
    return (
        <QueryClientProvider client={client}>
            <LanguageProvider>
                <div className="relative min-h-screen bg-[#F4F2EE]">
                    <aside className="fixed inset-y-4 left-4 rounded-[28px] bg-neutral-900" style={{ width: SIDEBAR }} />
                    <main className="grid gap-4 p-8 opacity-50" style={{ marginLeft: SIDEBAR + 32 }}>
                        <div className="h-12 rounded-2xl bg-white" />
                        <div className="h-24 rounded-2xl bg-white" />
                        <div className="h-64 rounded-2xl bg-white" />
                    </main>
                    <GuideShopStep
                        tenantId={TENANT_ID}
                        done={done}
                        revisit={done}
                        logoLater={logoLater}
                        onLater={() => {}}
                        status={status}
                        working={working}
                        businessName="السدرة"
                        locale="ar"
                        soundOn={false}
                        onToggleSound={() => {}}
                        pillLeft={SIDEBAR + 16 + 24}
                        onBack={() => {}}
                        onReturn={() => {}}
                        track={{
                            labels: true,
                            steps: FOUNDATION_STEPS.map((step) => ({
                                key: step,
                                label: LABELS[step],
                                state: step === "shop" ? "now" : status[step] ? "done" : "todo",
                            })),
                        }}
                    />
                </div>
            </LanguageProvider>
        </QueryClientProvider>
    );
}

const meta = {
    title: "Merchant guide/Shop name and logo",
    component: Frame,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A new shop: the signup name is filled in, the logo box waits, «بعدين» is offered. */
export const FirstVisit: Story = { args: { working: config() } };

/** The logo was put off: after the first product it comes back, the last thing before opening. */
export const LogoLast: Story = { args: { working: config(), logoLater: true } };

/** Opened again from the steps across the top, once the name and logo are in. */
export const Done: Story = { args: { working: config(LOGO), done: true } };
