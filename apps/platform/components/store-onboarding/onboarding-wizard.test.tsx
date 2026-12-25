import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const authedFetch = vi.fn();
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: (...args: unknown[]) => authedFetch(...args) }));
vi.mock("@/lib/supabase", () => ({
    supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
vi.mock("next/navigation", async () => ({
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: (await import("@/lib/testing/address")).useAddressParams,
}));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k, language: "en" }),
    useTextDir: () => "ltr",
}));
const plan = vi.hoisted(() => ({ allowed: true }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
// Both have their own tests; here they would need the support thread.
vi.mock("./setup-help-offer", () => ({ SetupHelpOffer: () => null }));
vi.mock("@/components/store-looks/ask-for-change", () => ({ AskForChange: () => null }));

import { OnboardingWizard } from "./onboarding-wizard";
import { FALLBACK_INDUSTRIES } from "@/lib/wizard-industry-types";
import { WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import { stubElementSize } from "@/lib/testing/element-size";
import { useUpgradeStore } from "@/store/use-upgrade-store";

afterEach(() => {
    cleanup();
    plan.allowed = true;
    useUpgradeStore.getState().hide();
});

const writtenCopy = {
    hero: { headline: { ar: "عطور زهراء", en: "Zahraa scents" }, sub: { ar: "عطور فرنسية", en: "French scents" }, cta: { ar: "تسوق", en: "Shop" } },
    story: { title: { ar: "قصتنا", en: "Our story" }, body: { ar: "نبيع عطوراً فرنسية أصلية", en: "We sell original French perfume" } },
    about: { title: { ar: "من نحن", en: "About" }, body: { ar: "متجر عطور", en: "A perfume shop" } },
    pillars: [1, 2, 3].map((i) => ({ title: { ar: `ميزة ${i}`, en: `Point ${i}` }, body: { ar: "نص", en: "Text" } })),
    trust: [1, 2, 3, 4].map((i) => ({ ar: `ثقة ${i}`, en: `Trust ${i}` })),
    faq: [1, 2, 3].map((i) => ({ q: { ar: `سؤال ${i}`, en: `Q ${i}` }, a: { ar: "جواب", en: "A" } })),
    bestsellers: { eyebrow: { ar: "الأكثر", en: "Top" }, heading: { ar: "الأكثر مبيعاً", en: "Bestsellers" }, sub: { ar: "اختيارنا", en: "Our pick" } },
    tagline: { ar: "عطرك", en: "Your scent" },
};

function openBasics() {
    render(
        <OnboardingWizard
            tenantId="t1"
            defaultBusinessName="Zahraa"
            industries={FALLBACK_INDUSTRIES}
            businessTypes={[]}
        />,
    );
    fireEvent.click(screen.getByText(FALLBACK_INDUSTRIES[1].name));
    fireEvent.click(screen.getByText("wizard.nav.continue"));
}

describe("the setup wizard's description (Fermi B11)", () => {
    beforeEach(() => {
        authedFetch.mockReset();
    });

    it("writes the store text from what the merchant typed when they leave the box, and waits for it before creating", async () => {
        let answer: (r: Response) => void = () => {};
        authedFetch.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)));
        openBasics();
        const box = screen.getByTestId("wizard-sells");
        fireEvent.change(box, { target: { value: "عطور فرنسية أصلية" } });
        fireEvent.blur(box);

        expect(authedFetch).toHaveBeenCalledTimes(1);
        const [url, init] = authedFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toBe("/api/ai/store-copy");
        expect(JSON.parse(String(init.body))).toMatchObject({ sells: "عطور فرنسية أصلية", business_name: "Zahraa" });
        expect((screen.getByText("wizard.nav.create").closest("button") as HTMLButtonElement).disabled).toBe(true);

        answer(new Response(JSON.stringify({ copy: writtenCopy }), { status: 200 }));
        await waitFor(() => expect(screen.getByTestId("wizard-copy-ready")).toBeTruthy());
        expect((screen.getByText("wizard.nav.create").closest("button") as HTMLButtonElement).disabled).toBe(false);
    });

    it("does not write again when the merchant leaves the box without changing it", async () => {
        authedFetch.mockResolvedValue(new Response(JSON.stringify({ copy: writtenCopy }), { status: 200 }));
        openBasics();
        const box = screen.getByTestId("wizard-sells");
        fireEvent.change(box, { target: { value: "عطور فرنسية أصلية" } });
        fireEvent.blur(box);
        await waitFor(() => expect(screen.getByTestId("wizard-copy-ready")).toBeTruthy());
        fireEvent.click(screen.getByTestId("wizard-copy-discard"));
        fireEvent.blur(box);
        expect(authedFetch).toHaveBeenCalledTimes(1);
    });

    it("leaves an empty box alone: the store keeps its pack's words", () => {
        openBasics();
        fireEvent.blur(screen.getByTestId("wizard-sells"));
        expect(authedFetch).not.toHaveBeenCalled();
    });
});

describe("the setup wizard's looks: a wall of shops to open (Ali, 25 Dec), by plan (plans phase 2, round 4)", () => {
    /** Beauty: its look is «beauty». */
    const TRADE = FALLBACK_INDUSTRIES[1];

    // The window's code is fetched when a look first opens. Reading it here keeps a slow machine from timing that out.
    beforeAll(() => import("@/components/store-looks/look-picker"));
    beforeEach(() => {
        stubElementSize(1084, 900);
        window.history.replaceState(null, "", "/store/onboarding");
    });
    afterEach(() => vi.unstubAllGlobals());

    function openLooks() {
        render(
            <OnboardingWizard
                tenantId="t1"
                defaultBusinessName="Zahraa"
                industries={FALLBACK_INDUSTRIES}
                businessTypes={[]}
            />,
        );
        fireEvent.click(screen.getByText(TRADE.name));
    }
    /** Every look on the wall, as a button that opens its shop. */
    const looks = () => screen.getAllByRole("button", { name: /^looks\.card\.open/ });
    const locked = () => looks().filter((b) => b.getAttribute("data-locked") === "true");

    it("shows a real picture of every look, the trade's own first and picked already", () => {
        openLooks();
        expect(looks()).toHaveLength(WALL_LOOKS.length);
        const first = looks()[0];
        expect(first.querySelector("img")?.getAttribute("src")).toBe(`/looks/${TRADE.recommended_template_id}-top.webp`);
        expect(within(first).getByText("looks.tag.picked")).toBeTruthy();
        expect(screen.getAllByText("looks.tag.picked")).toHaveLength(1);
        // Those drawn for its trade come next, and say so.
        expect(within(looks()[1]).getByText("looks.tag.suits")).toBeTruthy();
        // Its picture on the wall may be far up the page from the button that goes on with it.
        expect(screen.getByTestId("picked-look").querySelector("img")?.getAttribute("src")).toBe(`/looks/${TRADE.recommended_template_id}-top.webp`);
    });

    it("opens a look as a preview shop, and choosing it there goes on with it", async () => {
        openLooks();
        fireEvent.click(looks()[1]);
        const pick = await screen.findByText("looks.pick");
        expect(window.location.search).toMatch(/^\?look=/);
        fireEvent.click(pick);
        expect(screen.getByTestId("wizard-sells")).toBeTruthy();
        await waitFor(() => expect(window.location.search).toBe(""));
        // Back at the wall, the picked one is the one that was chosen.
        fireEvent.click(screen.getByText("wizard.nav.back"));
        expect(within(looks()[1]).getByText("looks.tag.picked")).toBeTruthy();
    });

    it("Team picks any look", () => {
        openLooks();
        expect(screen.queryByTestId("plan-locked-row-store.looks")).toBeNull();
        expect(locked()).toHaveLength(0);
    });

    it("Start keeps the trade's look; another opens to look at, and its button leads to the plans", async () => {
        plan.allowed = false;
        openLooks();
        expect(screen.getByTestId("plan-locked-row-store.looks")).toBeTruthy();
        expect(locked()).toHaveLength(WALL_LOOKS.length - 1);
        expect(looks()[0].getAttribute("data-locked")).toBeNull();

        fireEvent.click(locked()[0]);
        const shop = await screen.findByRole("dialog");
        expect(within(shop).queryByText("looks.pick")).toBeNull();
        fireEvent.click(within(shop).getByTestId("plan-locked-row-store.looks"));
        expect(useUpgradeStore.getState().feature).toBe("store.looks");
    });
});
