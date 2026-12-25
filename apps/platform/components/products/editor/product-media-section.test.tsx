// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProductMediaSection } from "./product-media-section";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import type { PhotoChanges } from "./use-photo-changes";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("../product-image-upload", () => ({
    ProductImageUpload: ({ value, onChange }: { value: string; onChange: (url: string) => void }) => (
        <button type="button" data-testid="main" onClick={() => onChange("https://img.example/new.jpg")}>
            {value}
        </button>
    ),
}));
vi.mock("./product-clip-field", () => ({ ProductClipField: () => <div data-testid="clip" /> }));
vi.mock("../product-gallery-section", () => ({ ProductGallerySection: () => null }));
vi.mock("@/lib/upload-product-image", () => ({ uploadProductImage: vi.fn() }));

afterEach(cleanup);

const form = { image_url: "https://img.example/p.jpg", is_supply: false } as ProductEditorFormData;

describe("ProductMediaSection setup guide", () => {
    it("gives the guide the photo upload alone to light, not the section heading", () => {
        const { container } = render(<ProductMediaSection formData={form} updateField={vi.fn()} productId="p1" />);
        const lit = container.querySelector('[data-guide="product-media"]');
        expect(lit).toBeTruthy();
        expect(lit?.textContent).not.toContain("products.ed.media");
        expect(lit?.textContent).not.toContain("products.ed.editImage");
    });
});

describe("ProductMediaSection image editor", () => {
    it("opens and closes the editor without breaking the hook order", () => {
        render(<ProductMediaSection formData={form} updateField={vi.fn()} productId="p1" />);
        expect(screen.queryByText("products.img.title")).toBeNull();

        fireEvent.click(screen.getByText("products.ed.editImage"));
        expect(screen.getByText("products.img.title")).toBeTruthy();

        fireEvent.click(screen.getByText("products.img.cancel"));
        expect(screen.queryByText("products.img.title")).toBeNull();

        fireEvent.click(screen.getByText("products.ed.editImage"));
        expect(screen.getByText("products.img.title")).toBeTruthy();
    });
});

describe("ProductMediaSection main photo swap", () => {
    it("shows the photo waiting to become main, and a new main photo ends the swap", () => {
        const cancelSwap = vi.fn();
        const updateField = vi.fn();
        const changes = { swap: { imageId: "b", rowUrl: "https://img.example/b.jpg", mainUrl: form.image_url }, cancelSwap } as unknown as PhotoChanges;
        render(<ProductMediaSection formData={form} updateField={updateField} productId="p1" bare photoChanges={changes} />);
        expect(screen.getByTestId("main").textContent).toBe("https://img.example/b.jpg");
        fireEvent.click(screen.getByTestId("main"));
        expect(cancelSwap).toHaveBeenCalledTimes(1);
        expect(updateField).toHaveBeenCalledWith("image_url", "https://img.example/new.jpg");
    });
});

describe("ProductMediaSection short clip", () => {
    const shown = (over: Partial<ProductEditorFormData>) => {
        render(<ProductMediaSection formData={{ ...form, ...over }} updateField={vi.fn()} productId="p1" bare />);
        return screen.queryByTestId("clip") !== null;
    };

    it("asks for a clip only once there is a photo to play it in, and never on a supply", () => {
        expect(shown({})).toBe(true);
        cleanup();
        expect(shown({ image_url: "" })).toBe(false);
        cleanup();
        expect(shown({ is_supply: true })).toBe(false);
    });
});
