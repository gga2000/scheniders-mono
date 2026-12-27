import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { EditorInvalidField } from "@/hooks/use-product-editor";

/** The phone's product page: what a refused save opens, what follows a save, and when its button is there. */

const H = vi.hoisted(() => ({ model: {} as Record<string, unknown>, sheet: null as string | null, number: null as string | null }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-tenant", () => ({ useBusinessTypes: () => [] }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));
vi.mock("@/components/voice/voice-mic-button", () => ({ VoiceMicButton: () => null }));
vi.mock("@/components/products/editor/use-product-editor-page", () => ({ useProductEditorPage: () => H.model }));
vi.mock("@/components/products/editor/use-price-state", () => ({ usePriceState: () => ({}) }));
vi.mock("@/components/products/editor/use-stock-state", () => ({ useStockState: () => ({}) }));
vi.mock("@/components/products/editor/use-save-state", () => ({
    useSaveState: () => ({ saving: false, saveLabel: "save", needs: [], missing: 0, head: "ready", added: null, changes: [{ key: "name", name: "the name" }], changed: 1 }),
}));
vi.mock("./product-head", () => ({ ProductHead: () => null }));
vi.mock("./product-photos", () => ({ ProductPhotos: () => null }));
vi.mock("./product-details", () => ({ ProductDetails: ({ sheet }: { sheet: string | null }) => <p data-testid="sheet">{sheet}</p> }));
vi.mock("./product-numbers", () => ({
    ProductNumbers: () => null,
    ProductNumberSheet: ({ open }: { open: string | null }) => <p data-testid="number">{open}</p>,
    SmallPriceSheet: ({ open }: { open: boolean }) => (open ? <p>small price</p> : null),
}));

import { PhoneProductPage } from "./phone-product-page";

const updateField = vi.fn();
const saveAll = vi.fn();
const open = vi.fn();
const show = (over: Record<string, unknown> = {}, refused?: EditorInvalidField) => {
    H.model = {
        editor: { refusal: refused ? { field: refused } : null, hasDraft: false },
        mode: "edit", formData: { name: "perfume", price: 25_000 }, updateField, readOnly: false, guideFocus: false, product: null,
        rows: { open }, unsaved: false, photos: { count: 0 }, specs: { count: 0 }, saveAll, discardAll: vi.fn(), refusedWith: () => null,
        ...over,
    };
    render(<PhoneProductPage product={null} mode="edit" />);
};
const nameBox = () => screen.getByRole("textbox") as HTMLTextAreaElement;

Element.prototype.scrollIntoView = vi.fn();
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

beforeEach(() => [updateField, saveAll, open].forEach((spy) => spy.mockReset()));
afterEach(cleanup);

describe("a refused save", () => {
    it("goes to the name when that is what is missing", () => {
        show({}, "name");
        expect(document.activeElement).toBe(nameBox());
    });

    it("opens the price pad for a price, the sizes for a size, and the option for its code", () => {
        show({}, "price");
        expect(screen.getByTestId("number").textContent).toBe("price");
        cleanup();
        show({}, "variants");
        expect(screen.getByTestId("sheet").textContent).toBe("part:section-variants");
        cleanup();
        show({}, "sku");
        expect(screen.getByTestId("sheet").textContent).toBe("option:more-codes");
        expect(open).toHaveBeenCalledWith("more-codes");
    });
});

describe("the name", () => {
    it("stays one line, pasted line breaks included", () => {
        show();
        fireEvent.change(nameBox(), { target: { value: "rose\n  oud" } });
        expect(updateField).toHaveBeenCalledWith("name", "rose oud");
        expect(fireEvent.keyDown(nameBox(), { key: "Enter" })).toBe(false);
    });
});

describe("the save button", () => {
    it("comes up on a saved product only once something changed, never for someone who only reads", () => {
        show();
        expect(screen.queryByRole("button", { name: "save" })).toBeNull();
        cleanup();
        show({ unsaved: true });
        expect(screen.getByRole("button", { name: "save" })).toBeTruthy();
        cleanup();
        show({ unsaved: true, readOnly: true });
        expect(screen.queryByRole("button", { name: "save" })).toBeNull();
    });

    it("asks about a price that looks too small, and starts the next product at its name", async () => {
        saveAll.mockResolvedValueOnce("price").mockResolvedValueOnce("next");
        show({ mode: "create" });
        fireEvent.click(screen.getByRole("button", { name: "save" }));
        await waitFor(() => expect(screen.getByText("small price")).toBeTruthy());
        fireEvent.click(screen.getByRole("button", { name: "productEditor.bar.addNext" }));
        await waitFor(() => expect(document.activeElement).toBe(nameBox()));
        expect(saveAll.mock.calls).toEqual([[undefined], [true]]);
    });
});
