import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import type { PhotoTry } from "@/lib/product-photos/edit-groups";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { ProPhotos } from "./pro-photos";

/** Picking the shop's photos, starting them together, and taking one back. */

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
const inUse = vi.hoisted(() => ({ photos: [] as unknown[] }));
vi.mock("@/hooks/use-photo-edits", () => ({ usePhotosInUse: () => ({ photos: inUse.photos, loading: false }) }));

const product = (number: number): ShelfProduct => ({ id: `p${number}`, name: `عطر ${number}`, imageUrl: `https://shop.test/p${number}.jpg`, barcode: null, sizeBarcodes: [], hasSizes: false, photos: 1, searchText: `عطر ${number}` });
const shelf = (count: number) => Array.from({ length: count }, (_, i) => product(i + 1));
const own = (number: number) => ({ productId: `p${number}`, photo: `https://shop.test/p${number}.jpg` });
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
    in_set: false,
};

const start = vi.fn<PhotoEdits["start"]>(async () => []);
const keep = vi.fn<PhotoEdits["keep"]>(async () => undefined);
const restore = vi.fn<PhotoEdits["restore"]>(async () => undefined);
const onCompare = vi.fn();
const onStarted = vi.fn();

const open = (count: number, groups: PhotoEdits["groups"] = []) =>
    render(
        <LanguageProvider>
            <ProPhotos
                products={shelf(count)}
                edits={{ offer: { on: true, freeLeft: 20, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3 }, groups, sets: [], startSet: vi.fn(), keepSet: vi.fn(), buyPack: vi.fn(), dropSet: vi.fn(), start, keep, turnDown: vi.fn(), restore }}
                open={0}
                onBack={vi.fn()}
                onCompare={onCompare}
                onStarted={onStarted}
                onShoot={vi.fn()}
            />
        </LanguageProvider>,
    );
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const picked = () => screen.queryAllByRole("button", { pressed: true }).length;

// jsdom has no matchMedia. A phone: no mouse.
beforeEach(() => vi.stubGlobal("matchMedia", (media: string) => Object.assign(new EventTarget(), { matches: false, media })));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    localStorage.clear();
    inUse.photos = [];
});

describe("picking photos to make professional", () => {
    it("takes twelve at once and says why not a thirteenth", () => {
        open(14);
        expect(button("اختار صور").disabled).toBe(true);
        fireEvent.click(button("أول 12"));
        expect(button("سوّي 12 صورة").disabled).toBe(false);
        fireEvent.click(button("عطر 13"));
        expect(picked()).toBe(12);
        expect(toast).toHaveBeenCalledTimes(1);
        fireEvent.click(button("عطر 1"));
        fireEvent.click(button("عطر 13"));
        expect(picked()).toBe(12);
        expect(toast).toHaveBeenCalledTimes(1);
    });

    it("starts the picked ones on one background, and goes to look at them", async () => {
        open(3);
        fireEvent.click(button("عطر 1"));
        fireEvent.click(button("عطر 3"));
        fireEvent.click(screen.getByRole("radio", { name: "رملي" }));
        fireEvent.click(button("سوّي الصورتين"));
        await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
        expect(start.mock.calls).toEqual([[[own(1), own(3)], "sand"]]);
    });

    it("keeps the picks when no answer came", async () => {
        vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
        start.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        open(3);
        fireEvent.click(button("كلها"));
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(toast.error.mock.calls).toEqual([["ما وصلنا جواب. اختيارك باقي، جرّب مرة ثانية."]]));
        expect(picked()).toBe(3);
        expect(onStarted).not.toHaveBeenCalled();
    });

    it("tells how many stayed as they are and why, and goes on with the rest", async () => {
        open(3);
        start.mockResolvedValueOnce(["tries"]);
        fireEvent.click(button("كلها"));
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
        expect(toast.error.mock.calls).toEqual([["صورة وحدة بقت مثل ما هي", "خلصت المرات لهاي الصورة هذا الشهر."]]);

        start.mockResolvedValueOnce(["busy", "busy", "busy"]);
        fireEvent.click(button("سوّي 3 صور"));
        await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("3 صور بقت مثل ما هي", "وصلنا لحد اليوم. جرّب باجر."));
        expect(onStarted).toHaveBeenCalledTimes(1);
    });

    it("opens a new photo that waits for a choice instead of picking it", () => {
        const waiting = { key: "p2 photo", newest: "try", productId: "p2", original: own(2).photo, replaces: own(2).photo, state: "ready", ready: [], working: false, failure: null, background: "sand", triesLeft: 2, since: 0 } as const;
        open(3, [waiting]);
        fireEvent.click(button(/عطر 2/));
        expect(onCompare.mock.calls).toEqual([["p2"]]);
        fireEvent.click(button("كلها"));
        expect(picked()).toBe(2);
    });

    it("brings the merchant's own photo back, and the new one again", async () => {
        inUse.photos = [kept];
        open(3);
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
