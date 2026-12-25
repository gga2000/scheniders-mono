// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { serialColumns, type ProductEditorFormData } from "@/hooks/use-product-editor";
import { SellUnitFields } from "./sell-unit-fields";

const makeStickers = vi.hoisted(() => vi.fn());
const printed = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { id: "t1", slug: "rafidain", business_name: "عطور الرافدين" } }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrl: () => "https://rafidain.test" }));
vi.mock("@/hooks/use-piece-check", () => ({ useMakePieceStickers: () => ({ mutate: makeStickers, isPending: false }) }));
vi.mock("@/lib/print-html", () => ({ printHtmlDocument: printed }));

function Editor({ start, stickersFor }: { start: Partial<ProductEditorFormData>; stickersFor?: string }) {
    const [form, setForm] = useState({ name: "Envoy", sell_unit: null, unit_step: null, track_serials: false, check_by: null, ...start } as unknown as ProductEditorFormData);
    return (
        <>
            <SellUnitFields formData={form} updateField={(field, value) => setForm((was) => ({ ...was, [field]: value }))} lockedReason={null} stickersFor={stickersFor} />
            <output>{JSON.stringify(serialColumns(form))}</output>
        </>
    );
}
/** The two columns a save would write now. */
const saved = () => JSON.parse(screen.getByRole("status").textContent ?? "");
const serials = () => screen.getByRole("switch", { name: /serials.track/ });
const check = () => screen.getByRole("switch", { name: /pieceCheck.on/ });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("SellUnitFields: the original piece check", () => {
    it("asks for the numbers too when the check is switched on, by sticker first", () => {
        render(<Editor start={{}} />);
        fireEvent.click(check());
        expect(saved()).toEqual({ track_serials: true, check_by: "sticker" });
        fireEvent.click(screen.getByRole("radio", { name: /pieceCheck.boxHint/ }));
        expect(saved()).toEqual({ track_serials: true, check_by: "box" });
    });

    it("ends with the numbers it reads, and never applies to kilos", () => {
        render(<Editor start={{ track_serials: true, check_by: "box" }} />);
        fireEvent.click(serials());
        expect(saved()).toEqual({ track_serials: false, check_by: null });
        expect(serialColumns({ track_serials: true, check_by: "sticker", sell_unit: "kg" })).toEqual({ track_serials: false, check_by: null });
    });

    it("prints stickers only for a product saved with them", async () => {
        const { rerender } = render(<Editor start={{ track_serials: true, check_by: "sticker" }} />);
        expect(screen.queryByText("pieceCheck.print")).toBeNull();
        expect(screen.getByText("pieceCheck.saveFirst")).toBeTruthy();

        rerender(<Editor start={{}} stickersFor="p1" />);
        fireEvent.click(screen.getByText("pieceCheck.print"));
        fireEvent.click(screen.getByTestId("print-piece-stickers"));
        const [asked, { onSuccess }] = makeStickers.mock.calls[0];
        expect(asked).toEqual({ productId: "p1", count: 12 });
        onSuccess(["K7M2QX94TB"]);
        await waitFor(() => expect(printed).toHaveBeenCalledTimes(1));
        expect(printed.mock.calls[0][0]).toContain("https://rafidain.test/check/K7M2QX94TB");
    });
});
