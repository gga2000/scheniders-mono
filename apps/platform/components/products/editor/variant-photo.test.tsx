// @vitest-environment jsdom
// A photo picked for a size or colour is uploaded: a local preview address in
// its place would be saved with the product and show nothing to anyone else.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";

const upload = vi.hoisted(() => vi.fn<(file: File) => Promise<string>>());
vi.mock("@/lib/upload-product-image", () => ({ uploadProductImage: upload }));
const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
const reported = vi.hoisted(() => vi.fn());
vi.mock("@/lib/report-error", () => ({ reportError: reported }));
const t = (key: string) => key;
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "ar" }) }));

import { VariantMatrixTable, type VariantRowData } from "./variant-matrix-table";

const SMALL: VariantRowData = { name: "50 ml", price: 25000, cost: 10000, stock_quantity: 5, sku: "A-50", option_values: { size: "50 ml" } };
const LARGE: VariantRowData = { ...SMALL, name: "100 ml", sku: "A-100", option_values: { size: "100 ml" } };
const OPTIONS = [{ name: "size", values: ["50 ml", "100 ml"] }];
const onUpdate = vi.fn();
const table = (variants: VariantRowData[]) => (
    <VariantMatrixTable variants={variants} options={OPTIONS} onUpdateVariant={onUpdate} onApplyToAll={vi.fn()} productPrice={25000} productCost={10000} />
);
const pickers = (root: HTMLElement) => root.querySelectorAll<HTMLInputElement>('input[type="file"]');
const photo = (type = "image/jpeg") => new File([new Uint8Array([1])], "a.jpg", { type });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("a variant's photo", () => {
    it("is uploaded, and lands on its own row even when the rows moved meanwhile", async () => {
        let done: (url: string) => void = () => undefined;
        upload.mockReturnValueOnce(new Promise((resolve) => { done = resolve; }));
        const { container, rerender } = render(table([SMALL, LARGE]));
        fireEvent.change(pickers(container)[1], { target: { files: [photo()] } });
        rerender(table([LARGE]));
        done("https://cdn.test/a.jpg");
        await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(0, { image_url: "https://cdn.test/a.jpg" }));
        expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it("says so when the upload fails, and leaves the row as it was", async () => {
        upload.mockRejectedValueOnce(new Error("offline"));
        const { container } = render(table([SMALL]));
        fireEvent.change(pickers(container)[0], { target: { files: [photo()] } });
        await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("products.image.uploadFailed"));
        expect(reported).toHaveBeenCalledTimes(1);
        expect(onUpdate).not.toHaveBeenCalled();
    });

    it("refuses a file that is not a picture", () => {
        const { container } = render(table([SMALL]));
        fireEvent.change(pickers(container)[0], { target: { files: [photo("application/pdf")] } });
        expect(toasts.error).toHaveBeenCalledWith("products.image.notImage");
        expect(upload).not.toHaveBeenCalled();
    });
});
