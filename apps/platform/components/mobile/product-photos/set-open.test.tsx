import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import type { PhotoLook } from "@/lib/product-photos/looks";
import type { PhotoSet, SetPhoto } from "@/lib/product-photos/photo-sets";
import { SetOpen } from "./set-open";

/** The photos of a set: what is ticked, what it costs, and what is asked for. */

const toastError = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ toast: { error: toastError, success: vi.fn() } }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: ComponentProps<"a">) => <a {...props} /> }));

const photo = (look: PhotoLook, over: Partial<SetPhoto> = {}): SetPhoto => ({ id: look, look, words: null, state: "ready", url: `https://shop.test/${look}.jpg`, failure: null, inSet: true, createdAt: 0, ...over });
const setOf = (photos: SetPhoto[], over: Partial<PhotoSet> = {}): PhotoSet => ({
    id: "s1", productId: "p1", original: "https://shop.test/own.jpg", replaces: "https://shop.test/own.jpg", side: null, background: "sand", photos,
    working: photos.filter(({ state }) => state === "working").length, ready: photos.filter(({ state }) => state === "ready").length, worth: 0, used: [], seasonEnds: null, ...over,
});
const FOUR = [photo("clean"), photo("auto"), photo("side"), photo("close")];

const startSet = vi.fn<PhotoEdits["startSet"]>(async () => []);
const keepSet = vi.fn<PhotoEdits["keepSet"]>(async () => 0);
const dropSet = vi.fn<PhotoEdits["dropSet"]>(async () => undefined);
const onUsed = vi.fn();
const onDropped = vi.fn();
const buyPack = vi.fn<PhotoEdits["buyPack"]>(async () => undefined);
const PACKS = [{ photos: 10, priceIqd: 2000 }, { photos: 30, priceIqd: 5000 }, { photos: 100, priceIqd: 12500 }];
const open = (set: PhotoSet, over: Partial<PhotoEditOffer> = {}) =>
    render(
        <LanguageProvider>
            <SetOpen
                set={set}
                edits={{ offer: { on: true, freeLeft: 0, planPhotos: 0, packLeft: 0, packs: PACKS, feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null, ...over }, groups: [], sets: [set], startSet, startMany: vi.fn(), saveLook: vi.fn(), keepSet, buyPack, dropSet, start: vi.fn(), keep: vi.fn(), turnDown: vi.fn(), restore: vi.fn() }}
                onUsed={onUsed}
                onDropped={onDropped}
            />
        </LanguageProvider>,
    );
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const tick = (name: string) => fireEvent.click(button(`اختار: ${name}`));
const useButton = () => button(/^(استعمل|اختار صور)/);

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
});

describe("a set to choose from", () => {
    it("starts with nothing ticked, and says the price of what is", async () => {
        open(setOf(FOUR));
        expect(useButton().disabled).toBe(true);
        tick("نظيفة");
        tick("من الجانب");
        expect(useButton().textContent).toContain("350");
        tick("بمكان يناسبه");
        tick("من قريب");
        expect(useButton().textContent).toContain("500");
        tick("من قريب");
        fireEvent.click(useButton());
        await waitFor(() => expect(onUsed).toHaveBeenCalledWith(["clean", "auto", "side"].map((look) => `https://shop.test/${look}.jpg`)));
        expect(keepSet.mock.calls[0][1]).toEqual(["clean", "auto", "side"]);
    });

    it("speaks of no money while free photos cover it", () => {
        open(setOf(FOUR), { freeLeft: 5 });
        tick("نظيفة");
        expect(useButton().textContent).toBe("استعمل صورة وحدة");
    });

    it("keeps the ticks and offers a top-up when the wallet is short", async () => {
        keepSet.mockRejectedValueOnce(new PhotoEditRefused("wallet"));
        open(setOf(FOUR));
        tick("نظيفة");
        fireEvent.click(useButton());
        expect((await screen.findByRole("alert")).textContent).toContain("رصيد محفظتك ما يكفي");
        expect(onUsed).not.toHaveBeenCalled();
        expect(button("اختار: نظيفة").getAttribute("aria-pressed")).toBe("true");
    });

    it("takes from the shop's pack, and says how many are left of it", () => {
        open(setOf(FOUR), { packLeft: 8 });
        for (const look of ["نظيفة", "بمكان يناسبه", "من الجانب", "من قريب"]) tick(look);
        expect(useButton().textContent).toBe("استعمل 4 صور");
        expect(screen.getByText(/تنحسب 2 من رصيدك، ويبقالك 6/)).toBeTruthy();
        expect(screen.queryByRole("button", { name: "أرخص إذا اشتريت رصيد صور" })).toBeNull();
    });

    it("offers a pack where it is cheaper, and stays open when the wallet is short", async () => {
        open(setOf(FOUR));
        tick("نظيفة");
        expect(screen.queryByRole("button", { name: "أرخص إذا اشتريت رصيد صور" })).toBeNull();
        tick("من الجانب");
        fireEvent.click(button("أرخص إذا اشتريت رصيد صور"));
        const packs = within(screen.getByTestId("pack-sheet"));
        buyPack.mockRejectedValueOnce(new PhotoEditRefused("wallet"));
        fireEvent.click(packs.getByRole("button", { name: /^اشتري بـ/ }));
        expect((await packs.findByRole("alert")).textContent).toContain("رصيد محفظتك ما يكفي");
        fireEvent.click(packs.getByRole("radio", { name: /^10 صور/ }));
        fireEvent.click(packs.getByRole("button", { name: /^اشتري بـ/ }));
        await waitFor(() => expect(screen.queryByTestId("pack-sheet")).toBeNull());
        expect(buyPack.mock.calls).toEqual([[30], [10]]);
    });

    it("sells no pack to someone who may not buy one", () => {
        open(setOf(FOUR), { packs: [] });
        tick("من الجانب");
        expect(screen.queryByRole("button", { name: "أرخص إذا اشتريت رصيد صور" })).toBeNull();
    });

    it("asks for a failed one again as it was", async () => {
        open(setOf([photo("clean"), photo("side", { state: "failed", url: null, failure: "error" })], { side: "https://shop.test/back.jpg" }));
        fireEvent.click(button("جرّب مرة ثانية"));
        await waitFor(() => expect(startSet).toHaveBeenCalled());
        expect(startSet.mock.calls[0][0]).toEqual([{ productId: "p1", photoUrl: "https://shop.test/own.jpg", background: "sand", look: "side", setId: "s1", inSet: true, sideUrl: "https://shop.test/back.jpg" }]);
    });

    it("lets the whole set go", async () => {
        open(setOf(FOUR));
        fireEvent.click(button("ما أريد ولا وحدة"));
        expect(onDropped).toHaveBeenCalled();
        expect(dropSet).toHaveBeenCalledTimes(1);
    });
});

describe("one more photo", () => {
    const sheet = () => within(screen.getByTestId("add-look"));

    it("is made with one tap on a place, and the sheet stays when it is refused", async () => {
        startSet.mockResolvedValueOnce(["tries"]);
        open(setOf(FOUR));
        fireEvent.click(button("ضيف مشهد أو زاوية"));
        fireEvent.click(sheet().getByRole("button", { name: "بخور وعود" }));
        await waitFor(() => expect(toastError).toHaveBeenCalledWith("خلصت المرات لهاي الصورة هذا الشهر."));
        fireEvent.click(sheet().getByRole("button", { name: "بخور وعود" }));
        await waitFor(() => expect(screen.queryByTestId("add-look")).toBeNull());
        expect(startSet.mock.calls[1][0]).toEqual([{ productId: "p1", photoUrl: "https://shop.test/own.jpg", background: "sand", look: "oud", setId: "s1", inSet: false }]);
    });

    it("takes a place in the merchant's own words", async () => {
        open(setOf(FOUR));
        fireEvent.click(button("ضيف مشهد أو زاوية"));
        const make = sheet().getByRole<HTMLButtonElement>("button", { name: "سوّيها" });
        expect(make.disabled).toBe(true);
        fireEvent.change(sheet().getByLabelText("أو اكتب المكان بكلماتك"), { target: { value: "  يم البحر " } });
        fireEvent.click(make);
        await waitFor(() => expect(startSet).toHaveBeenCalled());
        expect(startSet.mock.calls[0][0][0]).toMatchObject({ look: "words", words: "يم البحر", inSet: false });
    });

    it("shows the back only when there is a photo of it", () => {
        open(setOf(FOUR));
        fireEvent.click(button("ضيف مشهد أو زاوية"));
        expect(sheet().queryByRole("button", { name: "من الظهر" })).toBeNull();
        cleanup();
        open(setOf(FOUR, { side: "https://shop.test/back.jpg" }));
        fireEvent.click(button("ضيف مشهد أو زاوية"));
        expect(sheet().getByRole("button", { name: "من الظهر" })).toBeTruthy();
    });
});
