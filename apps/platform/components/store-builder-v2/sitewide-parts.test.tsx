/// <reference types="vitest/globals" />

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { defaultGlobalSectionId, type GlobalSections, type SectionInstance } from "@scheniders/shared";
import { SitewideEditor, SitewideStrip, sitewideInstance, slotForSectionId } from "./sitewide-parts";

// Plans phase 2: these tests run on a plan that opens every store tool.
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

afterEach(cleanup);

const header: SectionInstance = { id: "hdr", type: "site_header", enabled: true, base: {} };

describe("sitewide helpers", () => {
    it("uses the store's own section, else the storefront's built-in default", () => {
        expect(sitewideInstance({ header }, "header")).toBe(header);
        const def = sitewideInstance({}, "footer");
        expect(def?.id).toBe(defaultGlobalSectionId("footer"));
        expect(def?.type).toBe("site_footer");
        expect(def?.enabled).toBe(true);
    });

    it("maps a preview click to its slot", () => {
        const g: GlobalSections = { header };
        expect(slotForSectionId(g, "hdr")).toBe("header");
        expect(slotForSectionId(g, "__default_promo_bar__")).toBe("promo_bar");
        expect(slotForSectionId(g, "some-page-section")).toBeNull();
        expect(slotForSectionId(g, null)).toBeNull();
    });
});

describe("SitewideStrip", () => {
    it("lists top bar, header and footer, and hides one from the store", () => {
        const onChange = vi.fn();
        const onEdit = vi.fn();
        render(<SitewideStrip globals={{ header }} onChange={onChange} onEdit={onEdit} locale="en" />);
        expect(screen.getByTestId("sitewide-edit-promo_bar").textContent).toContain("Top bar");
        expect(screen.getByTestId("sitewide-edit-header").textContent).toContain("Header");
        expect(screen.getByTestId("sitewide-edit-footer").textContent).toContain("Footer");

        fireEvent.click(screen.getByTestId("sitewide-toggle-header"));
        expect(onChange).toHaveBeenCalledWith("header", { ...header, enabled: false });

        fireEvent.click(screen.getByTestId("sitewide-edit-footer"));
        expect(onEdit).toHaveBeenCalledWith("footer");
    });
});

describe("SitewideEditor", () => {
    it("opens the slot's form and goes back", () => {
        const onEdit = vi.fn();
        render(
            <SitewideEditor
                globals={{ header }}
                onChange={() => {}}
                editing="header"
                onEdit={onEdit}
                locale="en"
            />,
        );
        expect(screen.getByTestId("sitewide-editor-header")).toBeTruthy();
        fireEvent.click(screen.getByTestId("sitewide-back"));
        expect(onEdit).toHaveBeenCalledWith(null);
    });

    it("says when the open part is hidden, and shows it from its form", () => {
        // Store health's «your footer is hidden» fix opens the footer's form.
        const onChange = vi.fn();
        const hidden: SectionInstance = { id: "ftr", type: "site_footer", enabled: false, base: {} };
        render(
            <SitewideEditor
                globals={{ footer: hidden }}
                onChange={onChange}
                editing="footer"
                onEdit={() => {}}
                locale="ar"
            />,
        );
        expect(screen.getByTestId("sitewide-hidden").textContent).toContain("مخفي — الزباين ما يشوفوه.");
        fireEvent.click(screen.getByTestId("sitewide-show"));
        expect(onChange).toHaveBeenCalledWith("footer", { ...hidden, enabled: true });
    });

    it("has no hidden note on a part shoppers see", () => {
        render(<SitewideEditor globals={{ header }} onChange={() => {}} editing="header" onEdit={() => {}} locale="en" />);
        expect(screen.queryByTestId("sitewide-hidden")).toBeNull();
    });

    it("brings the field a health fix points at into view, once", () => {
        // The store health «footer shows no phone» fix opens the footer's
        // form at its layout, the one choice that puts the phone in it.
        const scrolled: Element[] = [];
        const original = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (this: Element) {
            scrolled.push(this);
        };
        const onDone = vi.fn();
        const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
            cb(0);
            return 0;
        });
        try {
            render(
                <SitewideEditor
                    globals={{}}
                    onChange={() => {}}
                    editing="footer"
                    onEdit={() => {}}
                    locale="en"
                    focusField="layout"
                    onFocusFieldDone={onDone}
                />,
            );
        } finally {
            Element.prototype.scrollIntoView = original;
            raf.mockRestore();
        }
        expect(scrolled).toHaveLength(1);
        expect((scrolled[0] as HTMLElement).dataset.testid).toMatch(/^auto-form-(?:\w+\.)*layout(?:-|$)/);
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});
