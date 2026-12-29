/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render as rtlRender, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * Reference fields (product_id, *_href, …) now render resource pickers,
 * which read the catalogue through react-query. Wrap every render so those
 * fields mount; retry is off so a hook with no session settles immediately
 * instead of holding the test open.
 */
function render(ui: React.ReactElement) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
import { z } from "zod";

vi.mock("@/lib/supabase", () => ({
    supabase: {
        storage: {
            from: () => ({
                upload: () => Promise.resolve({ error: null }),
                getPublicUrl: () => ({ data: { publicUrl: "https://example.com/x.png" } }),
            }),
        },
    },
}));

vi.mock("@/hooks/use-toast", () => ({
    toast: { success: vi.fn(), error: vi.fn() },
}));

import { AutoForm } from "./auto-form";
import { EditorShippedSettingsProvider } from "@/lib/editor-shipped-settings-context";
import { getManifestEntry } from "@/lib/sections-manifest";
import { DELIVERY_TIME_LABEL, DOOR_CHECK_LABELS } from "@scheniders/shared/service-promises";

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    cleanup();
});

describe("AutoForm", () => {
    it("renders an input for a string field", () => {
        const schema = z.object({ title: z.string() });
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={schema}
                value={{ title: "Hello" }}
                onChange={onChange}
            />,
        );
        const input = screen.getByTestId("auto-form-root.title-input") as HTMLInputElement;
        expect(input.value).toBe("Hello");
        fireEvent.change(input, { target: { value: "World" } });
        expect(onChange).toHaveBeenCalledWith({ title: "World" });
    });

    it("renders a number input for a number field with min/max", () => {
        const schema = z.object({
            count: z.number().int().min(1).max(20),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ count: 5 }}
                onChange={() => {}}
            />,
        );
        const input = screen.getByTestId("auto-form-root.count-input") as HTMLInputElement;
        expect(input.type).toBe("number");
        expect(input.min).toBe("1");
        expect(input.max).toBe("20");
    });

    it("renders a slider for a bounded number and commits drags (C7)", () => {
        const schema = z.object({ opacity: z.number().min(0).max(1) });
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={schema}
                value={{ opacity: 0.5 }}
                onChange={onChange}
            />,
        );
        const slider = screen.getByTestId(
            "auto-form-root.opacity-slider",
        ) as HTMLInputElement;
        expect(slider.type).toBe("range");
        // Float range → fine step.
        expect(slider.step).toBe("0.01");
        fireEvent.change(slider, { target: { value: "0.8" } });
        expect(onChange).toHaveBeenCalledWith({ opacity: 0.8 });
    });

    it("writes a wide range as a number with its limits: no slider can stop at 25,000 between 1,000 and 5,000,000", () => {
        const schema = z.object({ start: z.number().int().min(1000).max(5_000_000), share: z.number().int().min(0).max(1000) });
        render(<AutoForm schema={schema} value={{ start: 25000, share: 40 }} onChange={() => {}} />);
        expect(screen.queryByTestId("auto-form-root.start-slider")).toBeNull();
        expect((screen.getByTestId("auto-form-root.start-input") as HTMLInputElement).value).toBe("25000");
        expect(screen.getByText("Min: 1,000 · Max: 5,000,000")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.share-slider")).toBeTruthy();
    });

    it("clearing a required number snaps to min, not 0 (C12)", () => {
        const schema = z.object({ limit: z.number().int().min(1).max(20) });
        const onChange = vi.fn();
        render(
            <AutoForm schema={schema} value={{ limit: 5 }} onChange={onChange} />,
        );
        const input = screen.getByTestId(
            "auto-form-root.limit-input",
        ) as HTMLInputElement;
        fireEvent.change(input, { target: { value: "" } });
        expect(onChange).toHaveBeenCalledWith({ limit: 1 });
    });

    it("a number outside the range waits, and settles on the nearest one the section takes", () => {
        const schema = z.object({ count: z.number().int().min(10).max(20) });
        const onChange = vi.fn();
        render(<AutoForm schema={schema} value={{ count: 12 }} onChange={onChange} />);
        const input = screen.getByTestId("auto-form-root.count-input") as HTMLInputElement;
        // On the way to "15": 1 alone is not a count this section takes.
        fireEvent.change(input, { target: { value: "1" } });
        expect(onChange).not.toHaveBeenCalled();
        expect(input.value).toBe("1");
        fireEvent.change(input, { target: { value: "15" } });
        expect(onChange).toHaveBeenLastCalledWith({ count: 15 });
        fireEvent.change(input, { target: { value: "99" } });
        expect(onChange).toHaveBeenCalledTimes(1);
        fireEvent.blur(input);
        expect(onChange).toHaveBeenLastCalledWith({ count: 20 });
        fireEvent.change(input, { target: { value: "11.6" } });
        fireEvent.blur(input);
        expect(onChange).toHaveBeenLastCalledWith({ count: 12 });
    });

    it("emptying a product a section requires keeps the section's props valid", () => {
        const schema = z.object({ product_id: z.string() });
        const onChange = vi.fn();
        render(<AutoForm schema={schema} value={{ product_id: "gone" }} onChange={onChange} />);
        fireEvent.click(screen.getByRole("button", { name: "Clear" }));
        expect(onChange).toHaveBeenLastCalledWith({ product_id: "" });
    });

    it("shows an unset on/off setting as a switch that is off, not an add button", () => {
        render(
            <AutoForm
                schema={z.object({ flag: z.boolean().optional() })}
                value={{}}
                onChange={() => {}}
            />,
        );
        expect(screen.queryByTestId("auto-form-root.flag-set")).toBeNull();
        const sw = screen.getByTestId("auto-form-root.flag-switch");
        expect(sw.getAttribute("aria-checked")).toBe("false");
    });

    it("offers an unset optional choice as \"Default\", and clears back to it", () => {
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={z.object({ layout: z.enum(["cards", "ledger"]).optional() })}
                value={{}}
                onChange={onChange}
            />,
        );
        expect(screen.queryByTestId("auto-form-root.layout-set")).toBeNull();
        const def = screen.getByTestId("auto-form-root.layout-option-default");
        expect(def.getAttribute("aria-checked")).toBe("true");
        fireEvent.click(screen.getByTestId("auto-form-root.layout-option-ledger"));
        expect(onChange).toHaveBeenLastCalledWith({ layout: "ledger" });
    });

    it("shows an unset on/off setting in the section's default state", () => {
        const entry = getManifestEntry("pdp_buy_box");
        if (!entry) throw new Error("pdp_buy_box missing from the manifest");
        const { container } = render(
            <AutoForm
                schema={entry.schema as unknown as z.ZodObject<z.ZodRawShape>}
                value={{}}
                sectionType="pdp_buy_box"
                onChange={() => {}}
            />,
        );
        // Open every group: only the first one starts open.
        container
            .querySelectorAll('[aria-expanded="false"]')
            .forEach((el) => fireEvent.click(el));
        const sw = container.querySelector('[data-testid$=".show_cod_card-switch"]');
        expect(sw?.getAttribute("aria-checked")).toBe("true");
    });

    it("shows an unset gallery switch the way each order-page layout reads it", () => {
        const entry = getManifestEntry("pdp_direct_order");
        if (!entry) throw new Error("pdp_direct_order missing from the manifest");
        const galleryState = (layout: string): string | null | undefined => {
            const { container, unmount } = render(
                <AutoForm
                    schema={entry.schema as unknown as z.ZodObject<z.ZodRawShape>}
                    value={{ layout }}
                    sectionType="pdp_direct_order"
                    onChange={() => {}}
                />,
            );
            container
                .querySelectorAll('[aria-expanded="false"]')
                .forEach((el) => fireEvent.click(el));
            const state = container
                .querySelector('[data-testid$=".show_gallery-switch"]')
                ?.getAttribute("aria-checked");
            unmount();
            return state;
        };
        expect(galleryState("express")).toBe("true");
        expect(galleryState("classic")).toBe("false");
    });

    it("offers Reset to default when props differ, and resets on click (C2)", () => {
        const defaults = getManifestEntry("trust_strip")?.defaultProps as
            | Record<string, unknown>
            | undefined;
        expect(defaults).toBeTruthy();
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={z.object({})}
                value={{ __changed: true }}
                sectionType="trust_strip"
                onChange={onChange}
            />,
        );
        fireEvent.click(screen.getByTestId("auto-form-reset-default"));
        expect(onChange).toHaveBeenCalledWith(defaults);
    });

    it("Reset keeps the store's look, which is no setting of the section", () => {
        const entry = getManifestEntry("product_grid");
        if (!entry) throw new Error("no product_grid");
        const onChange = vi.fn();
        render(<AutoForm schema={entry.schema} value={{ mode: "manual", look_id: "t2_volt" }} sectionType="product_grid" onChange={onChange} />);
        fireEvent.click(screen.getByTestId("auto-form-reset-default"));
        const back: unknown = onChange.mock.calls[0]?.[0];
        expect(back).toEqual({ ...(entry.defaultProps as Record<string, unknown>), look_id: "t2_volt" });
        // Back at the default, with only the look on top: nothing to reset.
        cleanup();
        render(<AutoForm schema={entry.schema} value={back} sectionType="product_grid" onChange={onChange} />);
        expect(screen.queryByTestId("auto-form-reset-default")).toBeNull();
    });

    it("Reset puts back what the store's template ships for this section", async () => {
        const entry = getManifestEntry("product_grid");
        if (!entry) throw new Error("no product_grid");
        const shipped = { mode: "auto", catalog_controls: true, look_id: "t2_volt" };
        const instance = { id: "grid-1", type: "product_grid", enabled: true, base: { mode: "auto", look_id: "t2_volt" } };
        const onChange = vi.fn();
        const ask = vi.fn(async (id: string) => (id === "grid-1" ? shipped : null));
        const form = (section: typeof instance) => (
            <EditorShippedSettingsProvider value={ask}>
                <AutoForm schema={entry.schema} value={section.base} sectionType="product_grid" sectionInstance={section} onChange={onChange} />
            </EditorShippedSettingsProvider>
        );
        render(form(instance));
        fireEvent.click(screen.getByTestId("auto-form-reset-default"));
        await waitFor(() => expect(onChange).toHaveBeenCalledWith(shipped));
        // A section the template doesn't place goes back to its own defaults.
        cleanup();
        render(form({ ...instance, id: "added" }));
        fireEvent.click(screen.getByTestId("auto-form-reset-default"));
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ ...(entry.defaultProps as Record<string, unknown>), look_id: "t2_volt" }));
    });

    it("hides Reset to default when props already equal the default (C2)", () => {
        const defaults = getManifestEntry("trust_strip")?.defaultProps as
            | Record<string, unknown>
            | undefined;
        render(
            <AutoForm
                schema={z.object({})}
                value={defaults}
                sectionType="trust_strip"
                onChange={() => {}}
            />,
        );
        expect(screen.queryByTestId("auto-form-reset-default")).toBeNull();
    });

    it("renders a switch for a boolean", () => {
        const schema = z.object({ enabled: z.boolean() });
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={schema}
                value={{ enabled: false }}
                onChange={onChange}
            />,
        );
        const sw = screen.getByTestId("auto-form-root.enabled-switch");
        expect(sw.getAttribute("aria-checked")).toBe("false");
        fireEvent.click(sw);
        expect(onChange).toHaveBeenCalledWith({ enabled: true });
    });

    it("renders a segmented control for an enum with 3 options", () => {
        const schema = z.object({
            mode: z.enum(["auto", "manual", "mixed"]),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ mode: "auto" }}
                onChange={() => {}}
            />,
        );
        expect(screen.getByTestId("auto-form-root.mode-segmented")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.mode-option-auto")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.mode-option-manual")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.mode-option-mixed")).toBeTruthy();
    });

    it("an optional enum clears through its Default choice, with no extra Clear link", () => {
        const schema = z.object({
            mode: z.enum(["auto", "manual"]).optional(),
        });
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={schema}
                value={{ mode: "auto" }}
                onChange={onChange}
            />,
        );
        expect(screen.queryByTestId("auto-form-root.mode-clear")).toBeNull();
        fireEvent.click(screen.getByTestId("auto-form-root.mode-option-default"));
        expect(onChange).toHaveBeenCalled();
    });

    it("renders a dropdown for an enum with 6 options", () => {
        const schema = z.object({
            tint: z.enum(["red", "green", "blue", "yellow", "purple", "orange"]),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ tint: "red" }}
                onChange={() => {}}
            />,
        );
        const select = screen.getByTestId("auto-form-root.tint-select") as HTMLSelectElement;
        expect(select.tagName).toBe("SELECT");
        expect(select.options.length).toBe(6);
    });

    it("recursive object renders nested fields", () => {
        const schema = z.object({
            query: z.object({
                sort: z.string(),
                limit: z.number(),
            }),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ query: { sort: "newest", limit: 8 } }}
                onChange={() => {}}
            />,
        );
        expect(screen.getByTestId("auto-form-root.query-object")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.query.sort-input")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.query.limit-input")).toBeTruthy();
    });

    it("array of strings renders repeater with add/remove", () => {
        const schema = z.object({
            tags: z.array(z.string()),
        });
        let current: { tags: string[] } = { tags: ["one"] };
        const onChange = vi.fn((v) => {
            current = v as { tags: string[] };
        });
        const { rerender } = render(
            <AutoForm schema={schema} value={current} onChange={onChange} />,
        );
        expect(screen.getByTestId("auto-form-root.tags-array")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.tags-item-0")).toBeTruthy();

        fireEvent.click(screen.getByTestId("auto-form-root.tags-add"));
        expect(onChange).toHaveBeenCalled();
        expect(current.tags.length).toBe(2);

        rerender(<AutoForm schema={schema} value={current} onChange={onChange} />);
        fireEvent.click(screen.getByTestId("auto-form-root.tags-item-1-remove"));
        expect(current.tags.length).toBe(1);
    });

    it("a list stops at the most and the fewest items its section takes", () => {
        const schema = z.object({ tags: z.array(z.string()).min(1).max(2) });
        const { rerender } = render(<AutoForm schema={schema} value={{ tags: ["a", "b"] }} onChange={() => {}} />);
        const button = (name: string) => screen.getByTestId(`auto-form-root.tags-${name}`) as HTMLButtonElement;
        expect(button("add").disabled).toBe(true);
        expect(button("item-0-duplicate").disabled).toBe(true);
        expect(button("item-0-remove").disabled).toBe(false);
        expect(screen.getByTestId("auto-form-root.tags-full").textContent).toContain("Remove one");
        expect(screen.getByTestId("auto-form-root.tags-array").textContent).toContain("2 of 2");

        rerender(
            <QueryClientProvider client={new QueryClient()}>
                <AutoForm schema={schema} value={{ tags: ["a"] }} onChange={() => {}} />
            </QueryClientProvider>,
        );
        expect(button("add").disabled).toBe(false);
        expect(button("item-0-remove").disabled).toBe(true);
        expect(screen.queryByTestId("auto-form-root.tags-full")).toBeNull();
    });

    it("I18nString object renders <I18nStringInput />", () => {
        const i18nSchema = z
            .object({
                en: z.string().optional(),
                ar: z.string().optional(),
                ku: z.string().optional(),
            })
            .passthrough();
        const schema = z.object({ title_i18n: i18nSchema });
        render(
            <AutoForm
                schema={schema}
                value={{ title_i18n: { en: "Hi" } }}
                onChange={() => {}}
            />,
        );
        // I18nStringInput emits these test ids using the prefix. The
        // non-active locales tuck behind a single translations toggle.
        expect(screen.getByTestId("auto-form-root.title_i18n-root")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.title_i18n-input")).toBeTruthy();
        fireEvent.click(
            screen.getByTestId("auto-form-root.title_i18n-translations-toggle"),
        );
        expect(screen.getByTestId("auto-form-root.title_i18n-input-ar")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.title_i18n-input-ku")).toBeTruthy();
    });

    it(".describe('multiline') renders textarea instead of input", () => {
        const schema = z.object({
            bio: z.string().describe("multiline"),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ bio: "Long text…" }}
                onChange={() => {}}
            />,
        );
        const ta = screen.getByTestId("auto-form-root.bio-textarea") as HTMLTextAreaElement;
        expect(ta.tagName).toBe("TEXTAREA");
    });

    it(".describe('color') renders color picker", () => {
        const schema = z.object({
            primary: z.string().describe("color"),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ primary: "#ff00aa" }}
                onChange={() => {}}
            />,
        );
        const colorInput = screen.getByTestId("auto-form-root.primary-color") as HTMLInputElement;
        const hexInput = screen.getByTestId("auto-form-root.primary-hex") as HTMLInputElement;
        expect(colorInput.type).toBe("color");
        expect(hexInput.value).toBe("#ff00aa");
    });

    it(".describe('image') renders an image upload control", () => {
        const schema = z.object({
            image_url: z.string().describe("image").optional(),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ image_url: "https://example.com/img.png" }}
                onChange={() => {}}
            />,
        );
        expect(screen.getByTestId("auto-form-root.image_url-preview")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.image_url-upload")).toBeTruthy();
        expect(screen.getByTestId("auto-form-root.image_url-url")).toBeTruthy();
    });

    it("shows a photo that came with the store's look from the store, and not its address", () => {
        render(
            <AutoForm
                schema={z.object({ image_url: z.string().describe("image") })}
                value={{ image_url: "/example-products/looks/t4_siniya/tray.webp" }}
                onChange={() => {}}
            />,
        );
        const shown = screen.getByTestId("auto-form-root.image_url-preview").querySelector("img");
        // This app has no such file: only the storefront's own folder does.
        expect(shown?.getAttribute("src")).toMatch(/^https?:\/\/[^/]+\/example-products\/looks\/t4_siniya\/tray\.webp$/);
        expect(screen.queryByTestId("auto-form-root.image_url-url")).toBeNull();
        expect(screen.getByTestId("auto-form-root.image_url-remove")).toBeTruthy();
    });

    it("takes a photo the merchant uploaded out again, also where the section always has the field", () => {
        // An upload's address means nothing to a merchant, so its link box
        // is hidden and could not be emptied.
        const upload = "https://x.supabase.co/storage/v1/object/public/tenant-assets/t/section-1.jpg";
        const onChange = vi.fn();
        render(
            <AutoForm
                schema={z.object({ image_url: z.string().describe("image") })}
                value={{ image_url: upload }}
                onChange={onChange}
            />,
        );
        expect(screen.queryByTestId("auto-form-root.image_url-url")).toBeNull();
        fireEvent.click(screen.getByTestId("auto-form-root.image_url-remove"));
        expect(onChange).toHaveBeenCalledWith({ image_url: "" });
    });

    it("optional field unset shows Set affordance", () => {
        const schema = z.object({
            note: z.string().optional(),
        });
        const onChange = vi.fn();
        render(
            <AutoForm schema={schema} value={{}} onChange={onChange} />,
        );
        expect(screen.getByTestId("auto-form-root.note-unset")).toBeTruthy();
        fireEvent.click(screen.getByTestId("auto-form-root.note-set"));
        expect(onChange).toHaveBeenCalledWith({ note: "" });
    });

    it("forwards activeLocale to I18nStringInput — defaults to 'en'", () => {
        const i18nSchema = z.object({
            en: z.string().optional(),
            ar: z.string().optional(),
            ku: z.string().optional(),
        });
        const schema = z.object({ title_i18n: i18nSchema });
        render(
            <AutoForm
                schema={schema}
                value={{ title_i18n: { en: "Hi", ar: "مرحبا" } }}
                onChange={() => {}}
            />,
        );
        const root = screen.getByTestId("auto-form-root.title_i18n-root");
        expect(root.getAttribute("data-active-locale")).toBe("en");
        // The primary input shows the English value.
        const primary = screen.getByTestId(
            "auto-form-root.title_i18n-input",
        ) as HTMLInputElement;
        expect(primary.value).toBe("Hi");
    });

    it("passing activeLocale='ar' makes Arabic the primary input", () => {
        const i18nSchema = z.object({
            en: z.string().optional(),
            ar: z.string().optional(),
            ku: z.string().optional(),
        });
        const schema = z.object({ title_i18n: i18nSchema });
        render(
            <AutoForm
                schema={schema}
                value={{ title_i18n: { en: "Hi", ar: "مرحبا" } }}
                onChange={() => {}}
                activeLocale="ar"
            />,
        );
        const root = screen.getByTestId("auto-form-root.title_i18n-root");
        expect(root.getAttribute("data-active-locale")).toBe("ar");
        const primary = screen.getByTestId(
            "auto-form-root.title_i18n-input",
        ) as HTMLInputElement;
        expect(primary.value).toBe("مرحبا");
    });

    it("rerendering with a new activeLocale flips the primary input", () => {
        const i18nSchema = z.object({
            en: z.string().optional(),
            ar: z.string().optional(),
            ku: z.string().optional(),
        });
        const schema = z.object({ title_i18n: i18nSchema });
        const value = { title_i18n: { en: "Hi", ar: "مرحبا", ku: "سڵاو" } };
        const { rerender } = render(
            <AutoForm
                schema={schema}
                value={value}
                onChange={() => {}}
                activeLocale="en"
            />,
        );
        let primary = screen.getByTestId(
            "auto-form-root.title_i18n-input",
        ) as HTMLInputElement;
        expect(primary.value).toBe("Hi");

        rerender(
            <AutoForm
                schema={schema}
                value={value}
                onChange={() => {}}
                activeLocale="ku"
            />,
        );
        primary = screen.getByTestId(
            "auto-form-root.title_i18n-input",
        ) as HTMLInputElement;
        expect(primary.value).toBe("سڵاو");
        const root = screen.getByTestId("auto-form-root.title_i18n-root");
        expect(root.getAttribute("data-active-locale")).toBe("ku");
    });

    it("activeLocale propagates through nested objects and arrays", () => {
        const i18nSchema = z.object({
            en: z.string().optional(),
            ar: z.string().optional(),
            ku: z.string().optional(),
        });
        const schema = z.object({
            pills: z.array(
                z.object({
                    label_i18n: i18nSchema,
                }),
            ),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ pills: [{ label_i18n: { en: "One", ar: "واحد" } }] }}
                onChange={() => {}}
                activeLocale="ar"
            />,
        );
        // Items collapse by default (C8) — expand the first one, then the
        // i18n input inside it must carry the active locale.
        fireEvent.click(
            screen.getByTestId("auto-form-root.pills-item-0-toggle"),
        );
        const roots = document.querySelectorAll('[data-active-locale="ar"]');
        expect(roots.length).toBeGreaterThanOrEqual(1);
    });

    /* ─ Item 2 (Phase 3c): grouped (Essentials/Style/Logic) renderer ── */

    it("renders Essentials/Style/Logic groups when sectionType is a known section type", () => {
        // Uses hero_image (a known section type). The schema includes fields
        // from all three groups so every accordion renders:
        //   essential → title_i18n  (ends with _i18n)
        //   style     → align       (exact STYLE_EXACT match)
        //   logic     → cta_href    (ends with _href)
        const schema = z.object({
            title_i18n: z.object({
                en: z.string().optional(),
                ar: z.string().optional(),
                ku: z.string().optional(),
            }),
            align: z.enum(["start", "center"]),
            cta_href: z.string(),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ title_i18n: { en: "Hi" }, align: "start", cta_href: "/x" }}
                onChange={() => {}}
                sectionType="hero_image"
            />,
        );
        expect(screen.getByTestId("auto-form-grouped")).toBeTruthy();
        expect(screen.getByTestId("auto-form-group-essential")).toBeTruthy();
        expect(screen.getByTestId("auto-form-group-style")).toBeTruthy();
        expect(screen.getByTestId("auto-form-group-logic")).toBeTruthy();
        // Essentials is open by default → title_i18n (essential) renders.
        expect(screen.getByTestId("auto-form-essential.title_i18n-root")).toBeTruthy();
        // cta_href is logic, group is collapsed by default, so its control
        // should NOT be in the DOM right now. (It is a link picker rather
        // than a text input — see lib/section-field-widgets.ts.)
        expect(
            screen.queryByTestId("auto-form-logic.cta_href-picker"),
        ).toBeNull();
    });

    it("toggles a group collapse/expand when its header is clicked", () => {
        const schema = z.object({
            title_i18n: z.object({
                en: z.string().optional(),
                ar: z.string().optional(),
                ku: z.string().optional(),
            }),
            cta_href: z.string(),
        });
        render(
            <AutoForm
                schema={schema}
                value={{ title_i18n: { en: "Hi" }, cta_href: "/x" }}
                onChange={() => {}}
                sectionType="hero_image"
            />,
        );
        const logicToggle = screen.getByTestId("auto-form-group-logic-toggle");
        // Initially collapsed.
        expect(logicToggle.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(logicToggle);
        expect(logicToggle.getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("auto-form-group-logic-body")).toBeTruthy();
        // Now the cta_href input mounts inside the logic group.
        expect(screen.getByTestId("auto-form-logic.cta_href-picker")).toBeTruthy();
        // Toggle back closed.
        fireEvent.click(logicToggle);
        expect(logicToggle.getAttribute("aria-expanded")).toBe("false");
    });

    it("renders flat (no grouping) when sectionType is omitted or unknown", () => {
        const schema = z.object({ title: z.string() });

        // Case A: sectionType omitted entirely.
        const { rerender, unmount } = render(
            <AutoForm
                schema={schema}
                value={{ title: "x" }}
                onChange={() => {}}
            />,
        );
        expect(screen.queryByTestId("auto-form-grouped")).toBeNull();
        expect(screen.getByTestId("auto-form-root.title-input")).toBeTruthy();

        // Case B: sectionType provided but not registered.
        rerender(
            <AutoForm
                schema={schema}
                value={{ title: "x" }}
                onChange={() => {}}
                sectionType="totally_unknown_section_type"
            />,
        );
        expect(screen.queryByTestId("auto-form-grouped")).toBeNull();
        expect(screen.getByTestId("auto-form-root.title-input")).toBeTruthy();
        unmount();
    });
});

/** Render a section's own form in Arabic with every group and item open. */
function openSectionForm(sectionType: string, value: Record<string, unknown>): HTMLElement {
    const entry = getManifestEntry(sectionType);
    if (!entry) throw new Error(`${sectionType} missing from the manifest`);
    const { container } = render(
        <AutoForm
            schema={entry.schema as unknown as z.ZodObject<z.ZodRawShape>}
            value={value}
            sectionType={sectionType}
            onChange={() => {}}
            activeLocale="ar"
        />,
    );
    container
        .querySelectorAll('[data-testid^="auto-form-group-"][aria-expanded="false"]')
        .forEach((el) => fireEvent.click(el));
    container.querySelectorAll("[data-testid]").forEach((el) => {
        if (/-item-\d+-toggle$/.test(el.getAttribute("data-testid") ?? "")) fireEvent.click(el);
    });
    return container;
}

/* ─ Field labels: a section's own words for its own fields ────────── */

describe("AutoForm field labels", () => {
    it("labels the delivery promise's own hours in the section's words, set or not", () => {
        for (const own of [{}, { own_baghdad_hours: 24, own_provinces_hours: 72 }]) {
            openSectionForm("delivery_promise", {
                heading_i18n: { ar: "وعد التوصيل" },
                governorates_covered: ["Baghdad"],
                ...own,
            });
            expect(screen.getByText("وقت التوصيل لبغداد (بالساعات)")).toBeTruthy();
            expect(screen.getByText("وقت التوصيل لباقي المحافظات (بالساعات)")).toBeTruthy();
            expect(screen.queryByText(/Own (Baghdad|Provinces) Hours/)).toBeNull();
            cleanup();
        }
    });
});

/* ─ Promise notes: fields the store reads by the shop's settings ───── */

describe("AutoForm promise notes", () => {
    /** The note under each field of the open form whose test id ends in
     *  `suffix`. */
    function notesFor(sectionType: string, value: Record<string, unknown>): (suffix: string) => string | null {
        const container = openSectionForm(sectionType, value);
        return (suffix) =>
            container.querySelector(`[data-testid$="${suffix}-promise-note"]`)?.textContent ?? null;
    }

    it("a door-check label says it shows only while the door check is on; the delivery-time label says the store's time", () => {
        const note = notesFor("trust_strip", {
            pills: [
                { label_i18n: DOOR_CHECK_LABELS[0] },
                { label_i18n: DELIVERY_TIME_LABEL },
                { label_i18n: { ar: "منتجات أصلية", en: "Genuine products" } },
            ],
        });
        expect(note("pills.item_0.label_i18n")).toBe("تطلع بس لما يكون «وعد عند الباب» مشغّل بأجور التوصيل.");
        expect(note("pills.item_1.label_i18n")).toContain("«وقت التوصيل» بأجور التوصيل");
        expect(note("pills.item_2.label_i18n")).toBeNull();
    });

    it("a door-check slot always carries its note, and the fallback hours say the settings win", () => {
        const note = notesFor("delivery_promise", {
            heading_i18n: { ar: "وعد التوصيل" },
            governorates_covered: ["Baghdad"],
        });
        expect(note(".inspection_text_i18n")).toContain("«وعد عند الباب»");
        expect(note(".own_baghdad_hours")).toContain("«وقت التوصيل» بأجور التوصيل");
        expect(note(".own_provinces_hours")).toContain("«وقت التوصيل» بأجور التوصيل");
    });

    it("an answer left empty under a delivery question says the store answers it; the merchant's own question gets none", () => {
        const note = notesFor("faq_accordion", {
            items: [
                { q_i18n: { ar: "كم تستغرق مدة التوصيل؟" }, a_i18n: {} },
                { q_i18n: { ar: "عندكم فرع بالكرادة؟" }, a_i18n: {} },
            ],
        });
        expect(note("items.item_0.a_i18n")).toContain("ما يطلع السؤال");
        expect(note("items.item_1.a_i18n")).toBeNull();
    });
});
