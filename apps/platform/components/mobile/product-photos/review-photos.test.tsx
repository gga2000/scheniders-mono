// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { groupTries, type PhotoTry } from "@/lib/product-photos/edit-groups";
import { groupSets } from "@/lib/product-photos/photo-sets";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { ReviewPhotos } from "./review-photos";

vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));

const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const row = (id: string, product: string, over: Partial<PhotoTry> = {}): PhotoTry => ({
    id, product_id: product, source_url: `https://shop.test/${product}.jpg`, replaces_url: `https://shop.test/${product}.jpg`, background: "studio", status: "ready", result_url: `https://shop.test/${id}.jpg`, failure: null,
    created_at: at(3), finished_at: at(2), kept_at: null, price_iqd: 0, look: "clean", words: null, side_url: null, set_id: null, in_set: false, season_ends: null, ...over,
});
const inSet = { set_id: "s1", in_set: true, season_ends: null, created_at: at(1), finished_at: at(0) } as const;
const tries = [row("old", "rose", { created_at: at(5) }), row("new", "rose"), row("a", "oud", inSet), row("b", "oud", { ...inSet, look: "oud" })];
const product = (id: string, name: string): ShelfProduct => ({ id, name, imageUrl: `https://shop.test/${id}.jpg`, barcode: null, sizeBarcodes: [], hasSizes: false, isBox: false, price: 0, photos: 1, searchText: name });

const keep = vi.fn<PhotoEdits["keep"]>(async () => undefined);
const keepSet = vi.fn<PhotoEdits["keepSet"]>(async () => 0);
const onBack = vi.fn();
const open = () => {
    const edits: PhotoEdits = {
        offer: { on: true, freeLeft: 1, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null },
        groups: groupTries(tries, Date.now(), 3), sets: groupSets(tries, Date.now()),
        startSet: vi.fn(), keepSet, buyPack: vi.fn(), startMany: vi.fn(), saveLook: vi.fn(), dropSet: vi.fn(), start: vi.fn(), keep, turnDown: vi.fn(), restore: vi.fn(),
    };
    render(<LanguageProvider><ReviewPhotos products={[product("rose", "عطر الورد"), product("oud", "عطر العود")]} edits={edits} onLook={vi.fn()} onBack={onBack} /></LanguageProvider>);
};
const rowOf = (name: string) => within(screen.getAllByTestId("review-row").find((section) => section.textContent?.includes(name)) ?? document.body);
const useThem = () => screen.getByRole("button", { name: /^(استعمل|اختار صور)/ });

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("choosing for many products at once", () => {
    it("starts with everything ticked, but only the latest try of a photo made alone, and says the whole price", async () => {
        open();
        // One is free, the set's two are 250 and 100.
        expect(useThem().textContent).toMatch(/استعمل 3 صور.*350/);
        fireEvent.click(useThem());
        await waitFor(() => expect(keepSet).toHaveBeenCalledOnce());
        expect(keep.mock.calls.map(([one]) => one.id)).toEqual(["new"]);
        expect(keepSet.mock.calls[0][1]).toEqual(["a", "b"]);
    });

    it("uses one try in the place of another, never both", () => {
        open();
        const [older, newer] = rowOf("عطر الورد").getAllByRole("button").filter((button) => button.hasAttribute("aria-pressed"));
        fireEvent.click(older);
        expect([older, newer].map((button) => button.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
        expect(useThem().textContent).toContain("استعمل 3 صور");
    });

    it("leaves a product with nothing ticked waiting", async () => {
        open();
        for (const button of rowOf("عطر العود").getAllByRole("button", { pressed: true })) fireEvent.click(button);
        expect(useThem().textContent).toBe("استعمل صورة وحدة");
        fireEvent.click(useThem());
        await waitFor(() => expect(keep).toHaveBeenCalledOnce());
        expect(keepSet).not.toHaveBeenCalled();
        expect(onBack).not.toHaveBeenCalled();
    });

    it("stops where the wallet is short, and says where to fill it", async () => {
        keepSet.mockRejectedValueOnce(new PhotoEditRefused("wallet"));
        open();
        fireEvent.click(useThem());
        expect(await screen.findByRole("link", { name: "اشحن المحفظة" })).toBeTruthy();
        expect(keep).toHaveBeenCalledOnce();
        expect(onBack).not.toHaveBeenCalled();
    });
});
