import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import type { PhotoTry } from "@/lib/product-photos/edit-groups";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { NOTHING_CHOSEN, ProPhotos } from "./pro-photos";

/** Picking the shop's photos, starting them together, and taking one back. */

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
const inUse = vi.hoisted(() => ({ photos: [] as unknown[] }));
const sales = vi.hoisted(() => new Map<string, { timesSold: number }>());
vi.mock("@/hooks/use-product-sales-query", () => ({ useProductSalesQuery: () => ({ sales, loaded: true, unavailable: false }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop" }) }));
vi.mock("@/hooks/use-photo-edits", () => ({ usePhotosInUse: () => ({ photos: inUse.photos, loading: false }) }));

const product = (number: number): ShelfProduct => ({ id: `p${number}`, name: `عطر ${number}`, imageUrl: `https://shop.test/p${number}.jpg`, barcode: null, sizeBarcodes: [], hasSizes: false, isBox: false, price: 0, photos: 1, searchText: `عطر ${number}` });
const shelf = (count: number) => Array.from({ length: count }, (_, i) => product(i + 1));
const own = (number: number) => ({ productId: `p${number}`, photoUrl: `https://shop.test/p${number}.jpg` });
/** The photo of the first product, professional since yesterday. */
const kept: PhotoTry = {
    id: "kept",
    product_id: "p1",
    source_url: "https://shop.test/old.jpg",
    replaces_url: "https://shop.test/old.jpg",
    background: "sand",
    status: "kept",
    result_url: "https://shop.test/p1.jpg",
    failure: null,
    created_at: "2026-12-24T08:00:00Z",
    finished_at: "2026-12-24T08:01:00Z",
    kept_at: "2026-12-24T08:02:00Z",
    price_iqd: 100,
    look: "clean",
    words: null,
    side_url: null,
    set_id: null,
    in_set: false, season_ends: null,
};

const startMany = vi.fn<PhotoEdits["startMany"]>(async () => []);
const keep = vi.fn<PhotoEdits["keep"]>(async () => undefined);
const restore = vi.fn<PhotoEdits["restore"]>(async () => undefined);
const onCompare = vi.fn();
const onStarted = vi.fn();

type Season = ComponentProps<typeof ProPhotos>["season"];

/** The page keeps what is chosen. */
function Page({ count, groups, season }: { count: number; groups: PhotoEdits["groups"]; season: Season }) {
    const [draft, setDraft] = useState(NOTHING_CHOSEN);
    return (
            <ProPhotos
                season={season}
                draft={draft}
                onDraft={setDraft}
                onLook={vi.fn()}
                products={shelf(count)}
                edits={{ offer: { on: true, freeLeft: 20, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null }, groups, sets: [], startSet: vi.fn(), keepSet: vi.fn(), buyPack: vi.fn(), startMany, saveLook: vi.fn(), dropSet: vi.fn(), start: vi.fn(), keep, turnDown: vi.fn(), restore }}
                open={0}
                onBack={vi.fn()}
                onCompare={onCompare}
                onStarted={onStarted}
                onShoot={vi.fn()}
            />
    );
}
const open = (count: number, groups: PhotoEdits["groups"] = [], season: Season = null) =>
    render(
        <LanguageProvider>
            <Page count={count} groups={groups} season={season} />
        </LanguageProvider>,
    );
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const clean = () => fireEvent.click(screen.getByRole("radio", { name: "صور نظيفة" }));
const picked = () => screen.queryAllByRole("button", { pressed: true }).length;

// jsdom has no matchMedia. A phone: no mouse.
beforeEach(() => vi.stubGlobal("matchMedia", (media: string) => Object.assign(new EventTarget(), { matches: false, media })));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    localStorage.clear();
    inUse.photos = [];
    sales.clear();
});

describe("picking photos to make professional", () => {
    it("takes the whole shop at once, and tells the full price first", () => {
        open(30);
        expect(button("سوّي 30 صورة").disabled).toBe(false);
        // Twenty are free, ten cost 250 each.
        expect(screen.getByTestId("many-price").textContent).toContain("2,500");
        clean();
        expect(picked()).toBe(30);
        expect(screen.getByTestId("many-price").textContent).toContain("1,000");
        fireEvent.click(button("شيل الكل"));
        expect(button("اختار صور").disabled).toBe(true);
        expect(screen.getByTestId("many-price").textContent).not.toMatch(/\d/);
        fireEvent.click(button("الكل (30)"));
        expect(picked()).toBe(30);
    });

    it("takes a hundred at most, and says why not one more", () => {
        open(102);
        fireEvent.click(button("شيل الكل"));
        fireEvent.click(button("أول 100"));
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "عطر 101" } });
        fireEvent.click(button("عطر 101"));
        expect(toast).toHaveBeenCalledTimes(1);
        expect(button("سوّي 100 صورة").disabled).toBe(false);
    });

    it("begins a season with the best sellers, and stands them in until its last day", async () => {
        sales.set("p3", { timesSold: 9 });
        sales.set("p2", { timesSold: 1 });
        open(4, [], { season: "winter", inDays: 0, ends: "2027-03-01" });
        expect(picked()).toBe(2);
        expect(screen.getByText(/1\/3/)).toBeTruthy();
        fireEvent.click(button("سوّي الصورتين"));
        await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
        expect(startMany.mock.calls[0][0]).toMatchObject({ season: "winter", photos: [own(3), own(2)] });
    });

    it("starts the picked ones on one background, and goes to look at them", async () => {
        open(3);
        clean();
        fireEvent.click(button("عطر 2"));
        fireEvent.click(screen.getByRole("radio", { name: "رملي" }));
        fireEvent.click(button("سوّي الصورتين"));
        await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
        expect(startMany.mock.calls).toEqual([[{ photos: [own(1), own(3)], background: "sand", look: "clean" }]]);
    });

    it("keeps the picks when no answer came", async () => {
        vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
        startMany.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        open(3);
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(toast.error.mock.calls).toEqual([["ما وصلنا جواب. اختيارك باقي، جرّب مرة ثانية."]]));
        expect(picked()).toBe(3);
        expect(onStarted).not.toHaveBeenCalled();
    });

    it("tells how many stayed as they are and why, and goes on with the rest", async () => {
        open(3);
        startMany.mockResolvedValueOnce(["tries"]);
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
        expect(toast.error.mock.calls).toEqual([["صورة وحدة بقت مثل ما هي", "خلصت المرات لهاي الصورة هذا الشهر."]]);

        startMany.mockResolvedValueOnce(["busy", "busy", "busy"]);
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("3 صور بقت مثل ما هي", "وصلنا لحد اليوم. جرّب باجر."));
        expect(onStarted).toHaveBeenCalledTimes(1);
    });

    it("opens a new photo that waits for a choice instead of picking it", () => {
        const waiting = { key: "p2 photo", newest: "try", productId: "p2", original: own(2).photoUrl, replaces: own(2).photoUrl, state: "ready", ready: [], working: false, failure: null, background: "sand", triesLeft: 2, since: 0 } as const;
        open(3, [waiting]);
        fireEvent.click(button(/عطر 2/));
        expect(onCompare.mock.calls).toEqual([["p2"]]);
        expect(picked()).toBe(2);
    });

    it("brings the merchant's own photo back, and the new one again", async () => {
        inUse.photos = [kept];
        open(3);
        clean();
        expect(screen.getByText("صارت احترافية")).toBeTruthy();
        fireEvent.click(button("رجّع صورتي"));
        await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
        expect(restore.mock.calls).toEqual([[kept]]);
        const [title, { action }] = toast.success.mock.calls[0];
        expect(title).toBe("رجعت صورتك");
        expect(action.label).toBe("رجّع الجديدة");
        action.onClick();
        expect(keep.mock.calls).toEqual([[kept]]);
    });
});
