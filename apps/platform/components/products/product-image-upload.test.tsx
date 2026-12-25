// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { ProductImageUpload } from "./product-image-upload";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/components/support/contact-support-button", () => ({ ContactSupportButton: () => null }));
const upload = vi.fn(async (file: File) => `https://img.example/${file.name}`);
vi.mock("@/lib/upload-product-image", () => ({ uploadProductImage: (file: File) => upload(file) }));

afterEach(() => {
    cleanup();
    upload.mockClear();
});

const photo = (name: string) => new File(["x"], name, { type: "image/jpeg" });
const pick = (container: HTMLElement, files: File[]) =>
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files } });

describe("ProductImageUpload photos first", () => {
    it("makes the first of several photos the main one and hands the rest to the strip", async () => {
        const onChange = vi.fn();
        const onMoreFiles = vi.fn();
        const { container } = render(<ProductImageUpload value="" onChange={onChange} hero onMoreFiles={onMoreFiles} />);
        pick(container, [photo("a.jpg"), photo("b.jpg"), photo("c.jpg")]);
        await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith("https://img.example/a.jpg"));
        expect(upload).toHaveBeenCalledTimes(1);
        expect(onMoreFiles.mock.calls[0][0].map((f: File) => f.name)).toEqual(["b.jpg", "c.jpg"]);
    });

    it("with a main photo already there, sends all of several photos to the strip", () => {
        const onChange = vi.fn();
        const onMoreFiles = vi.fn();
        const { container } = render(<ProductImageUpload value="https://img.example/main.jpg" onChange={onChange} hero onMoreFiles={onMoreFiles} />);
        pick(container, [photo("b.jpg"), photo("c.jpg")]);
        expect(upload).not.toHaveBeenCalled();
        expect(onMoreFiles.mock.calls[0][0]).toHaveLength(2);
    });

    it("says in the shop's words when a photo cannot be opened, whatever its size", async () => {
        vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("no decoder")));
        const { container, findByText } = render(<ProductImageUpload value="" onChange={vi.fn()} hero />);
        pick(container, [new File(["x"], "IMG_1.HEIC", { type: "" })]);
        expect(await findByText("products.image.unreadable")).toBeTruthy();
        expect(upload).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it("without a strip, takes one photo", async () => {
        const onChange = vi.fn();
        const { container } = render(<ProductImageUpload value="" onChange={onChange} hero />);
        expect(container.querySelector('input[type="file"]')?.hasAttribute("multiple")).toBe(false);
        pick(container, [photo("a.jpg"), photo("b.jpg")]);
        await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
        expect(upload).toHaveBeenCalledTimes(1);
    });
});
