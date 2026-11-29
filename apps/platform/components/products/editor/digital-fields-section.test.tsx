// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";

/*
 * A digital product's file is the thing the shop sells, so it goes to the
 * private digital-files bucket in the shop's own folder, never to the public
 * product-images bucket, and the editor opens it through a short signed link.
 */

const TENANT = "10000000-0000-4000-8000-00000000000a";
const SUPABASE = "https://test.supabase.co";

const H = vi.hoisted(() => ({
    buckets: [] as string[],
    upload: vi.fn(),
    sign: vi.fn(),
    getPublicUrl: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
    tenantId: "10000000-0000-4000-8000-00000000000a" as string | null,
}));

vi.mock("@/lib/supabase", () => ({
    supabase: {
        storage: {
            from: (bucket: string) => {
                H.buckets.push(bucket);
                return { upload: H.upload, createSignedUrl: H.sign, getPublicUrl: H.getPublicUrl };
            },
        },
    },
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co" } }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: H.tenantId }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: H.toastError, success: H.toastSuccess } }));

import { DigitalFieldsSection } from "./digital-fields-section";

const form = (over: Partial<ProductEditorFormData> = {}) =>
    ({ download_url: "", file_size: "", license_key_pattern: "", ...over }) as ProductEditorFormData;

function pick(container: HTMLElement, file: File) {
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("no file input");
    fireEvent.change(input, { target: { files: [file] } });
}

const sized = (name: string, type: string, bytes: number) => {
    const file = new File(["x"], name, { type });
    Object.defineProperty(file, "size", { value: bytes });
    return file;
};

beforeEach(() => {
    H.buckets = [];
    H.upload.mockReset().mockResolvedValue({ data: { path: "p" }, error: null });
    H.sign.mockReset().mockResolvedValue({ data: { signedUrl: "https://test.supabase.co/storage/v1/object/sign/x?token=t" }, error: null });
    H.getPublicUrl.mockReset();
    H.toastError.mockReset();
    H.toastSuccess.mockReset();
    H.tenantId = TENANT;
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("DigitalFieldsSection upload", () => {
    it("uploads to the shop's folder in the private bucket and keeps no public link", async () => {
        const updateField = vi.fn();
        const { container } = render(<DigitalFieldsSection formData={form()} updateField={updateField} />);
        // Declared as anything: the stored type comes from the extension.
        pick(container, new File(["%PDF-1.7"], "Course Book.PDF", { type: "text/html" }));

        await waitFor(() => expect(H.upload).toHaveBeenCalledTimes(1));
        expect(H.buckets).toEqual(["digital-files"]);
        const [path, , options] = H.upload.mock.calls[0];
        expect(path).toMatch(new RegExp(`^${TENANT}/[0-9a-f-]{36}\\.pdf$`));
        expect(options).toEqual({ contentType: "application/pdf", upsert: false });
        expect(H.getPublicUrl).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(updateField).toHaveBeenCalledWith("download_url", `${SUPABASE}/storage/v1/object/authenticated/digital-files/${path}`),
        );
        expect(H.toastSuccess).toHaveBeenCalledWith("products.digital.uploaded");
    });

    it.each([
        ["a web page", sized("page.html", "text/html", 10), "products.digital.badType"],
        ["an SVG", sized("logo.svg", "image/svg+xml", 10), "products.digital.badType"],
        ["a program", sized("setup.exe", "application/octet-stream", 10), "products.digital.badType"],
        ["a file over 100 MB", sized("big.zip", "application/zip", 100 * 1024 * 1024 + 1), "products.digital.tooBig"],
    ])("refuses %s before uploading", async (_name, file, message) => {
        const updateField = vi.fn();
        const { container } = render(<DigitalFieldsSection formData={form()} updateField={updateField} />);
        pick(container, file);
        await waitFor(() => expect(H.toastError).toHaveBeenCalledWith(message));
        expect(H.upload).not.toHaveBeenCalled();
        expect(updateField).not.toHaveBeenCalled();
    });

    it("uploads nothing while the shop is not known", async () => {
        H.tenantId = null;
        const { container } = render(<DigitalFieldsSection formData={form()} updateField={vi.fn()} />);
        pick(container, sized("book.pdf", "application/pdf", 10));
        await waitFor(() => expect(H.toastError).toHaveBeenCalledWith("products.digital.uploadFailed"));
        expect(H.upload).not.toHaveBeenCalled();
    });
});

describe("DigitalFieldsSection open", () => {
    const path = `${TENANT}/a2222222-2222-4222-8222-222222222222.pdf`;

    it("opens the shop's own file through a short signed link", async () => {
        const open = vi.spyOn(window, "open").mockImplementation(() => null);
        render(
            <DigitalFieldsSection
                formData={form({ download_url: `${SUPABASE}/storage/v1/object/authenticated/digital-files/${path}` })}
                updateField={vi.fn()}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "products.digital.open" }));
        await waitFor(() => expect(open).toHaveBeenCalledWith("https://test.supabase.co/storage/v1/object/sign/x?token=t", "_blank", "noopener,noreferrer"));
        expect(H.buckets).toEqual(["digital-files"]);
        expect(H.sign).toHaveBeenCalledWith(path, 60);
        open.mockRestore();
    });

    it("says so when the link cannot be made", async () => {
        H.sign.mockResolvedValue({ data: null, error: new Error("denied") });
        const open = vi.spyOn(window, "open").mockImplementation(() => null);
        vi.spyOn(console, "error").mockImplementation(() => {});
        render(
            <DigitalFieldsSection
                formData={form({ download_url: `${SUPABASE}/storage/v1/object/authenticated/digital-files/${path}` })}
                updateField={vi.fn()}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "products.digital.open" }));
        await waitFor(() => expect(H.toastError).toHaveBeenCalledWith("products.digital.openFailed"));
        expect(open).not.toHaveBeenCalled();
        open.mockRestore();
    });

    it("keeps a pasted link a plain link", () => {
        const { container } = render(<DigitalFieldsSection formData={form({ download_url: "https://drive.example/book.zip" })} updateField={vi.fn()} />);
        expect(container.querySelector('a[href="https://drive.example/book.zip"]')).toBeTruthy();
        expect(screen.queryByRole("button", { name: "products.digital.open" })).toBeNull();
        expect(H.sign).not.toHaveBeenCalled();
    });
});
