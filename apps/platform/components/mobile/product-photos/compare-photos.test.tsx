import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import type { PhotoGroup, ReadyTry } from "@/lib/product-photos/edit-groups";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { ComparePhotos } from "./compare-photos";

/** Looking through the new photos: what each button does, what it costs, and what comes next. */

const toastError = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ toast: { error: toastError, success: vi.fn() } }));
// Its fetch-ahead needs the app's router and query client (quiet-link.test.tsx covers that); here only the link matters.
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: ComponentProps<"a">) => <a {...props} /> }));

let made = 0;
const tryOf = (product: string): ReadyTry => {
    made += 1;
    return {
        id: `try-${made}`,
        product_id: product,
        source_url: `https://shop.test/${product}.jpg`,
        replaces_url: `https://shop.test/${product}.jpg`,
        background: "sand",
        status: "ready",
        result_url: `https://shop.test/try-${made}.jpg`,
        failure: null,
        created_at: "2026-12-25T08:00:00Z",
        finished_at: "2026-12-25T08:01:00Z",
        kept_at: null,
        price_iqd: 0,
        look: "clean",
        words: null,
        side_url: null,
        set_id: null,
        in_set: false, season_ends: null,
    };
};
const groupOf = (product: string, over: Partial<PhotoGroup> = {}): PhotoGroup => {
    const ready = over.ready ?? [tryOf(product)];
    return {
        key: `${product} photo`,
        newest: ready[ready.length - 1]?.id ?? "lost",
        productId: product,
        original: `https://shop.test/${product}.jpg`,
        replaces: `https://shop.test/${product}.jpg`,
        state: "ready",
        ready,
        working: false,
        failure: null,
        background: "sand",
        triesLeft: 2,
        since: 0,
        ...over,
    };
};
const failedOf = (product: string) => groupOf(product, { state: "failed", ready: [], failure: "error" });

const product = (id: string, name: string): ShelfProduct => ({ id, name, imageUrl: `https://shop.test/${id}.jpg`, barcode: null, sizeBarcodes: [], hasSizes: false, isBox: false, price: 0, photos: 1, searchText: name });
const products = [product("rose", "عطر الورد"), product("oud", "عطر العود")];

const start = vi.fn<PhotoEdits["start"]>(async () => []);
const startSet = vi.fn<PhotoEdits["startSet"]>(async () => []);
const keep = vi.fn<PhotoEdits["keep"]>(async () => undefined);
const turnDown = vi.fn<PhotoEdits["turnDown"]>(async () => undefined);

/** The list as the hook keeps it: a decided photo leaves it. */
function Shop({ first, freeLeft, onSet }: { first: PhotoGroup[]; freeLeft: number; onSet: (() => void) | null }) {
    const [used, setUsed] = useState<string[]>([]);
    const [groups, setGroups] = useState(first);
    const without = (key: string) => setGroups((list) => list.filter((group) => group.key !== key));
    const edits: PhotoEdits = {
        offer: { on: true, freeLeft, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null },
        groups,
        sets: [],
        startSet,
        startMany: vi.fn(),
        saveLook: vi.fn(),
        keepSet: vi.fn(),
        buyPack: async () => undefined,
        dropSet: vi.fn(),
        start,
        keep: async (one) => {
            await keep(one);
            setGroups((list) => list.filter((group) => !group.ready.some((ready) => ready.id === one.id)));
        },
        turnDown: async (group) => {
            without(group.key);
            await turnDown(group).catch((error: unknown) => {
                setGroups((list) => [group, ...list]);
                throw error;
            });
        },
        restore: async () => undefined,
    };
    return <ComparePhotos edits={edits} products={products} startWith={null} used={used} onUsed={(url) => setUsed((known) => [...known, url])} onSet={onSet} onClose={vi.fn()} onMore={vi.fn()} />;
}
const open = (first: PhotoGroup[], { freeLeft = 5, see = true, onSet = null }: { freeLeft?: number; see?: boolean; onSet?: (() => void) | null } = {}) => {
    render(<LanguageProvider><Shop first={first} freeLeft={freeLeft} onSet={onSet} /></LanguageProvider>);
    if (see) arrive();
};

const stage = () => screen.getByTestId("compare-stage");
/** The pictures reach the phone, and the new one makes its entrance. */
const arrive = () => {
    vi.useFakeTimers();
    for (const picture of stage().querySelectorAll("img")) fireEvent.load(picture);
    act(() => void vi.advanceTimersByTime(10));
    vi.useRealTimers();
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
/** From the tick to the next photo. */
const tick = async () => {
    await screen.findByText("انحطت على المنتج");
    await waitFor(() => expect(screen.queryByText("انحطت على المنتج")).toBeNull(), { timeout: 3000 });
};

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("looking through the new photos", () => {
    it("lets a new photo be used only once it was seen", () => {
        open([groupOf("rose")], { see: false });
        expect(stage().dataset.shown).toBe("mine");
        expect(button("استعملها بالمتجر").disabled).toBe(true);
        arrive();
        expect(stage().dataset.shown).toBe(`try-${made}`);
        expect(button("استعملها بالمتجر").disabled).toBe(false);
    });

    it("puts it on the product, shows that, and goes on to the next one until the end", async () => {
        const [rose, oud] = [groupOf("rose"), groupOf("oud")];
        open([rose, oud]);
        expect(screen.getByText("1 من 2")).toBeTruthy();
        fireEvent.click(button("استعملها بالمتجر"));
        await tick();
        expect(keep.mock.calls).toEqual([[rose.ready[0]]]);

        expect(screen.getByText("عطر العود")).toBeTruthy();
        expect(screen.getByText("2 من 2")).toBeTruthy();
        fireEvent.click(button("خلّي صورتي"));
        expect(turnDown.mock.calls).toEqual([[oud]]);
        const end = within(screen.getByTestId("compare-end"));
        expect(end.getByText("1")).toBeTruthy();
        expect(end.getByText("صورة صارت احترافية")).toBeTruthy();
    });

    it("lets a second try lose to the first", async () => {
        const rose = groupOf("rose", { ready: [tryOf("rose"), tryOf("rose")] });
        open([rose]);
        expect(stage().dataset.shown).toBe(rose.ready[1].id);
        fireEvent.click(button("الجديدة 1"));
        expect(stage().dataset.shown).toBe(rose.ready[0].id);
        fireEvent.click(button("استعمل الجديدة 1"));
        await tick();
        expect(keep.mock.calls).toEqual([[rose.ready[0]]]);
    });

    it("says the price on the button once the free photos are gone", () => {
        open([groupOf("rose")], { freeLeft: 1 });
        expect(screen.queryByText(/100/)).toBeNull();
        cleanup();
        open([groupOf("rose")], { freeLeft: 0 });
        expect(button(/استعملها بالمتجر.*100/)).toBeTruthy();
        expect(screen.getByText(/تنخصم.*100.*من محفظتك/)).toBeTruthy();
    });

    it("stays on the photo when the wallet is short, and says where to fill it", async () => {
        keep.mockRejectedValueOnce(new PhotoEditRefused("wallet"));
        open([groupOf("rose")], { freeLeft: 0 });
        fireEvent.click(button(/استعملها بالمتجر/));
        const link = await screen.findByRole("link", { name: "اشحن المحفظة" });
        expect(link.getAttribute("href")).toContain("section=billing");
        expect(button(/استعملها بالمتجر/).disabled).toBe(false);
        expect(toastError).not.toHaveBeenCalled();
    });

    it("makes another one on the background chosen for it", async () => {
        open([groupOf("rose")]);
        fireEvent.click(button(/سوّيها من جديد.*باقيلك مرتين/));
        const sheet = within(screen.getByTestId("pro-sheet"));
        fireEvent.click(sheet.getByRole("radio", { name: "أبيض" }));
        fireEvent.click(sheet.getByRole("button", { name: "الكتابة غلط" }));
        fireEvent.click(sheet.getByRole("button", { name: "سوّيها" }));
        await waitFor(() => expect(screen.queryByTestId("pro-sheet")).toBeNull());
        expect(start.mock.calls).toEqual([[[{ productId: "rose", photo: "https://shop.test/rose.jpg" }], "white", "writing"]]);
    });

    it("has a scene made beside it, and stays on the photo", async () => {
        open([groupOf("rose")]);
        fireEvent.click(button("ضيف مشهد"));
        fireEvent.click(within(screen.getByTestId("add-look")).getByRole("button", { name: /حجر وشمس/ }));
        await waitFor(() => expect(screen.queryByTestId("add-look")).toBeNull());
        expect(startSet.mock.calls).toEqual([[[expect.objectContaining({ productId: "rose", photoUrl: "https://shop.test/rose.jpg", background: "sand", look: "stone", inSet: false })]]]);
        expect(screen.getByText("عطر الورد")).toBeTruthy();
    });

    it("lays the merchant's own photo over half of the new one, until it is looked at up close", () => {
        open([groupOf("rose")]);
        expect(screen.getByTestId("compare-split").querySelector("img")?.src).toBe("https://shop.test/rose.jpg");
        fireEvent.click(button("كبّر الصورة"));
        expect(screen.queryByTestId("compare-split")).toBeNull();
        fireEvent.click(button("صغّر الصورة"));
        fireEvent.click(button("صورتك"));
        expect(screen.queryByTestId("compare-split")).toBeNull();
    });

    it("tries a failed one again as it was", async () => {
        open([failedOf("rose")]);
        expect(screen.getByRole("alert").textContent).toContain("ما كدرنا نسوّي هاي الصورة");
        fireEvent.click(button("جرّب مرة ثانية"));
        await waitFor(() => expect(start.mock.calls).toEqual([[[{ productId: "rose", photo: "https://shop.test/rose.jpg" }], "sand"]]));
    });

    it("puts a photo off and comes back to it", () => {
        open([groupOf("rose"), groupOf("oud")]);
        fireEvent.click(button("بعدين"));
        expect(screen.getByText("عطر العود")).toBeTruthy();
        fireEvent.click(button("خلّي صورتي"));
        expect(screen.getByText("عطر الورد")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "بعدين" })).toBeNull();
    });

    it("goes on to a set that waits once nothing here does", async () => {
        const onSet = vi.fn();
        open([groupOf("rose"), groupOf("oud")], { onSet });
        fireEvent.click(button("خلّي صورتي"));
        expect(onSet).not.toHaveBeenCalled();
        fireEvent.click(button("خلّي صورتي"));
        await waitFor(() => expect(onSet).toHaveBeenCalledOnce());
    });

    it("brings a photo back when turning it down got no answer", async () => {
        vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
        turnDown.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        open([groupOf("rose")]);
        fireEvent.click(button("خلّي صورتي"));
        expect(await screen.findByText("عطر الورد")).toBeTruthy();
        expect(toastError.mock.calls).toEqual([["ما وصلنا جواب. جرّب مرة ثانية."]]);
    });

    it("shows one being made without anything to decide", () => {
        open([groupOf("rose", { state: "working", ready: [], working: true })], { see: false });
        expect(stage().textContent).toContain("دا نسوّي الجديدة");
        expect(screen.queryByRole("button", { name: /استعمل|خلّي/ })).toBeNull();
    });
});
