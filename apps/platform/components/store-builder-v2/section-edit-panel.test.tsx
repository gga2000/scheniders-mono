/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render as rtlRender, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Plans phase 2: these tests run on a plan that opens every store tool.
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

/**
 * Reference fields (product_id, *_href, …) render resource pickers, which
 * read the catalogue through react-query. Wrap every render so those fields
 * mount; retry is off so a hook with no session settles immediately.
 */
function render(ui: React.ReactElement) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
import type { LocaleCode, SectionInstance } from "@scheniders/shared";
import type { PolicyFacts } from "@scheniders/shared/policy-pages";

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

import { SectionEditPanel } from "./section-edit-panel";
import { EditorPolicyProvider } from "@/lib/editor-policy-context";
import { getManifestEntry } from "@/lib/sections-manifest";
import {
    SEEDED_CART_LINES_COPY,
    SEEDED_CART_SUMMARY_COPY,
    SEEDED_CHECKOUT_COPY,
    SEEDED_ORDER_FORM_COPY,
    SEEDED_STICKY_BAR_COPY,
    SEEDED_THANK_YOU_COPY,
} from "@/lib/__fixtures__/seeded-copy";

function heroInstance(overrides: Partial<SectionInstance> = {}): SectionInstance {
    return {
        id: "sec-hero-1",
        type: "hero_image",
        enabled: true,
        label: "",
        base: {
            title_i18n: { en: "Welcome!" },
            subtitle_i18n: { en: "Shop now." },
            cta_label_i18n: { en: "Shop" },
            cta_href: "/products",
            image_url: undefined,
            secondary_cta_kind: "none",
            secondary_cta_value: "",
            secondary_cta_label_i18n: { en: "Chat" },
            eyebrow_i18n: { en: "New" },
        },
        variants: [],
        ...overrides,
    };
}

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    cleanup();
});

describe("SectionEditPanel", () => {
    it("renders hero_image instance with its current props in editable fields", () => {
        render(
            <SectionEditPanel
                instance={heroInstance()}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        expect(screen.getByTestId("section-edit-panel")).toBeTruthy();
        // Section name header derived from manifest.
        expect(screen.getByText("Image hero")).toBeTruthy();
        // AutoForm rendered base properties — i18n title field present.
        // hero_image is grouped (Essentials/Style/Logic), so title_i18n
        // lives under the Essentials group and cta_href under Logic.
        expect(
            screen.getByTestId("auto-form-essential.title_i18n-root"),
        ).toBeTruthy();
        // Open the Logic group so its controls mount, then assert cta_href.
        // It renders as a link picker (see lib/section-field-widgets.ts):
        // "/products" is a store page, so the page <select> is preselected
        // with the stored value.
        fireEvent.click(screen.getByTestId("auto-form-group-logic-toggle"));
        const ctaPicker = screen.getByTestId(
            "auto-form-logic.cta_href-picker",
        ) as HTMLSelectElement;
        expect(ctaPicker.tagName).toBe("SELECT");
        expect(ctaPicker.value).toBe("/products");
    });

    it("changing the section label calls onChange with the updated label", () => {
        const onChange = vi.fn();
        render(
            <SectionEditPanel
                instance={heroInstance()}
                onChange={onChange}
                onClose={() => {}}
            />,
        );
        const labelInput = screen.getByTestId("section-edit-panel-label") as HTMLInputElement;
        fireEvent.change(labelInput, { target: { value: "Hero — Summer Sale" } });
        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.label).toBe("Hero — Summer Sale");
    });

    it("does not render an enabled switch — the row eye owns visibility (S3-12)", () => {
        render(
            <SectionEditPanel
                instance={heroInstance({ enabled: true })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        expect(screen.queryByTestId("section-edit-panel-enabled")).toBeNull();
    });

    it("closing fires onClose", () => {
        const onClose = vi.fn();
        render(
            <SectionEditPanel
                instance={heroInstance()}
                onChange={() => {}}
                onClose={onClose}
            />,
        );
        fireEvent.click(screen.getByTestId("section-edit-panel-close"));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows the variants empty state when no variants are present", () => {
        render(
            <SectionEditPanel
                instance={heroInstance({ variants: [] })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        expect(screen.getByTestId("variant-list-empty")).toBeTruthy();
    });

    it("shows the visibility 'always visible' empty state when no rules are set", () => {
        render(
            <SectionEditPanel
                instance={heroInstance({ visibility: undefined })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        expect(screen.getByTestId("section-edit-panel-visibility")).toBeTruthy();
        expect(
            screen.getByTestId("section-edit-panel-visibility-empty"),
        ).toBeTruthy();
    });

    it("renders existing visibility rules as removable chips", () => {
        const onChange = vi.fn();
        render(
            <SectionEditPanel
                instance={heroInstance({
                    visibility: [
                        { kind: "locale", values: ["ar"] },
                        { kind: "breakpoint", values: ["mobile"] },
                    ],
                })}
                onChange={onChange}
                onClose={() => {}}
            />,
        );
        expect(
            screen.getByTestId("section-edit-panel-visibility-chip-0"),
        ).toBeTruthy();
        expect(
            screen.getByTestId("section-edit-panel-visibility-chip-1"),
        ).toBeTruthy();
        // Remove the first chip → onChange fires with remaining rule.
        fireEvent.click(
            screen.getByTestId("section-edit-panel-visibility-chip-0-remove"),
        );
        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.visibility).toEqual([
            { kind: "breakpoint", values: ["mobile"] },
        ]);
    });

    it("clicking an 'Add visibility kind' button opens the wizard", async () => {
        render(
            <SectionEditPanel
                instance={heroInstance({ visibility: undefined })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        fireEvent.click(
            screen.getByTestId("section-edit-panel-visibility-add-locale"),
        );
        // The reused VariantAddWizard is the same modal used for variant
        // conditions — we just check it's in the DOM (step 2 view).
        expect(await screen.findByTestId("variant-add-wizard")).toBeTruthy();
    });

    it("lists variants when present", () => {
        render(
            <SectionEditPanel
                instance={heroInstance({
                    variants: [
                        {
                            id: "v1",
                            label: "Arabic",
                            conditions: [{ kind: "locale", values: ["ar"] }],
                            override: {},
                            priority: 1,
                        },
                    ],
                })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        expect(screen.getByTestId("variant-row-v1")).toBeTruthy();
        expect(screen.getByText("Arabic")).toBeTruthy();
    });

    it("opens a variant in its editor, and closes it again", async () => {
        render(
            <SectionEditPanel
                instance={heroInstance({
                    variants: [
                        {
                            id: "v1",
                            label: "Arabic",
                            conditions: [{ kind: "locale", values: ["ar"] }],
                            override: {},
                            priority: 1,
                        },
                    ],
                })}
                onChange={() => {}}
                onClose={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("variant-row-v1-edit"));
        const label = await screen.findByTestId("variant-editor-label");
        expect((label as HTMLInputElement).value).toBe("Arabic");
        fireEvent.click(screen.getByTestId("variant-editor-close"));
        expect(screen.queryByTestId("variant-editor")).toBeNull();
    });
});

describe("SectionEditPanel focusField", () => {
    it("brings the field a health fix points at into view, once", () => {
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
                <SectionEditPanel
                    instance={heroInstance()}
                    onChange={() => {}}
                    onClose={() => {}}
                    focusField="image_url"
                    onFocusFieldDone={onDone}
                />,
            );
        } finally {
            Element.prototype.scrollIntoView = original;
            raf.mockRestore();
        }
        expect(scrolled).toHaveLength(1);
        expect((scrolled[0] as HTMLElement).dataset.testid).toMatch(/^auto-form-(?:\w+\.)*image_url(?:-|$)/);
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});

describe("SectionEditPanel — policy page review card", () => {
    const facts = {
        shopName: "بيت الحقائب",
        commerce: null,
        whatsapp: "07802301677",
        phone: "07802301677",
    };
    function policy(base: Record<string, unknown>): SectionInstance {
        return { id: "sec-policy-1", type: "policy_content", enabled: true, base };
    }
    function renderOn(
        pageId: string,
        instance: SectionInstance,
        onChange = vi.fn(),
        pageFacts: PolicyFacts = facts,
        locale: LocaleCode = "en",
    ) {
        render(
            <EditorPolicyProvider value={{ pageId, facts: pageFacts }}>
                <SectionEditPanel instance={instance} onChange={onChange} onClose={() => {}} activeLocale={locale} />
            </EditorPolicyProvider>,
        );
        return onChange;
    }
    const SEEDED = { heading_i18n: { ar: "سياستنا", en: "Our policy" }, body_md_i18n: { ar: "## نظرة عامة\n\nنوصّل في كل العراق بنظام الدفع عند الاستلام مع فحص مجاني عند الوصول.\n\n## ماذا يشمل ذلك\n\n- فحص مجاني عند التسليم\n- شحن بنفس اليوم داخل بغداد\n- **إرجاع خلال 14 يوماً** للمنتجات غير المفتوحة\n- الدفع عند الاستلام في كل المحافظات\n\n## كيف تتواصل معنا\n\nنحن متواجدون عبر واتساب أو صفحة التواصل — نردّ خلال يوم عمل واحد." } };

    it("stands in for the seeded text's fields and accepts the written policy", () => {
        const onChange = renderOn("policy_shipping", policy(SEEDED));
        const card = screen.getByTestId("policy-review-card");
        expect(card.getAttribute("data-state")).toBe("pending");
        // The seeded «سياستنا» text is nothing shoppers see: no fields for it.
        expect(screen.queryByTestId("auto-form-essential.heading_i18n-root")).toBeNull();
        expect(screen.queryByTestId("auto-form-essential.body_md_i18n-root")).toBeNull();
        // The accept stamp is the platform's, never a field.
        expect(screen.queryAllByTestId(/reviewed_at/)).toHaveLength(0);
        fireEvent.click(screen.getByTestId("policy-review-accept"));
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(Number.isNaN(Date.parse(String(next.base.reviewed_at)))).toBe(false);
        expect(next.base.body_md_i18n).toEqual(SEEDED.body_md_i18n);
    });

    it("copies the written policy into the fields to start the merchant's own", () => {
        const onChange = renderOn("policy_shipping", policy({ heading_i18n: {}, body_md_i18n: {}, reviewed_at: "2026-11-29T10:00:00.000Z" }));
        expect(screen.getByTestId("policy-review-card").getAttribute("data-state")).toBe("accepted");
        expect(screen.queryByTestId("policy-review-accept")).toBeNull();
        fireEvent.click(screen.getByTestId("policy-review-write-own"));
        const next = onChange.mock.calls[0][0] as SectionInstance;
        const body = next.base.body_md_i18n as Record<string, string>;
        expect(body.ar).toContain("أجرة التوصيل 5,000 د.ع لكل المحافظات");
        expect(body.en).toContain("Delivery costs 5,000 IQD to every governorate");
        expect(next.base.heading_i18n).toEqual({ ar: "الشحن والتوصيل", en: "Shipping & delivery" });
    });

    it("shows the merchant's own text in the fields, with a way back to the written policy", () => {
        const onChange = renderOn("policy_returns", policy({ heading_i18n: { en: "Returns" }, body_md_i18n: { en: "7 days, unopened." } }));
        expect(screen.getByTestId("policy-review-card").getAttribute("data-state")).toBe("own");
        expect(screen.getByTestId("auto-form-essential.body_md_i18n-root")).toBeTruthy();
        fireEvent.click(screen.getByTestId("policy-review-use-built"));
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.base.heading_i18n).toEqual({});
        expect(next.base.body_md_i18n).toEqual({});
    });

    it("says the returns page names no return window, without sending the merchant to a setting", () => {
        renderOn("policy_returns", policy({ heading_i18n: {}, body_md_i18n: {} }));
        const hint = screen.getByTestId("policy-review-returns-hint");
        // No screen sets a return window: the hint points at none.
        expect(hint.textContent).not.toMatch(/have not set/);
        expect(screen.queryByTestId("policy-review-default-fees")).toBeNull();
    });

    it("says the shipping page states the platform's fees while the shop set none, and claims no more", () => {
        const onChange = renderOn("policy_shipping", policy({ heading_i18n: {}, body_md_i18n: {} }));
        // The term the page states there, as the checkout applies it.
        const note = screen.getByTestId("policy-review-default-fees").textContent ?? "";
        expect(note).toContain("delivery costs 5,000 IQD.");
        fireEvent.click(screen.getByTestId("policy-review-write-own"));
        const body = (onChange.mock.calls[0][0] as SectionInstance).base.body_md_i18n as Record<string, string>;
        expect(body.en).toContain("Delivery costs 5,000 IQD to every governorate");
        // The page also promises delivery everywhere and a confirmation,
        // which no setting holds: the card never says it promises only
        // what the merchant set.
        expect(screen.getByTestId("policy-review-card").textContent).not.toMatch(/promises nothing/);
    });

    it("names the platform fee in Arabic and Kurdish too", () => {
        for (const locale of ["ar", "ku"] as const) {
            renderOn("policy_shipping", policy({ heading_i18n: {}, body_md_i18n: {} }), vi.fn(), facts, locale);
            const note = screen.getByTestId("policy-review-default-fees").textContent ?? "";
            expect(note).toContain("5,000 د.ع");
            expect(note).not.toMatch(/[{}]/);
            cleanup();
        }
    });

    it("names no default fee once the shop set its own", () => {
        const withFees: PolicyFacts = { ...facts, commerce: { shipping: { default_rate: { fee_iqd: 4_000 } } } };
        renderOn("policy_shipping", policy({ heading_i18n: {}, body_md_i18n: {} }), vi.fn(), withFees);
        expect(screen.getByTestId("policy-review-card")).toBeTruthy();
        expect(screen.queryByTestId("policy-review-default-fees")).toBeNull();
    });

    it("shows no card for the same section on the about page", () => {
        renderOn("about", policy({ heading_i18n: {}, body_md_i18n: { en: "Our story" } }));
        expect(screen.queryByTestId("policy-review-card")).toBeNull();
        expect(screen.getByTestId("auto-form-essential.body_md_i18n-root")).toBeTruthy();
    });
});

describe("SectionEditPanel — copy a store was seeded with", () => {
    /** A section as a store created before the copy rewrite still holds
     *  it: today's defaults with the old seeded copy laid over them. */
    function seededBefore(type: string, copy: Record<string, unknown>): SectionInstance {
        const defaults = getManifestEntry(type)?.defaultProps;
        if (!defaults || typeof defaults !== "object") throw new Error(`no defaults for ${type}`);
        return {
            id: `sec-${type}`,
            type,
            enabled: true,
            base: { ...structuredClone(defaults), ...structuredClone(copy) },
        };
    }

    function renderSeeded(instance: SectionInstance, onChange = vi.fn()) {
        render(<SectionEditPanel instance={instance} onChange={onChange} onClose={() => {}} activeLocale="ar" />);
        return onChange;
    }

    it("the thank-you fields show the words shoppers see, and an edit saves those, not the old copy", () => {
        const onChange = renderSeeded(seededBefore("order_confirmation", SEEDED_THANK_YOU_COPY));
        expect(screen.queryByDisplayValue(SEEDED_THANK_YOU_COPY.call_promise_i18n.ar)).toBeNull();
        const promise = screen.getByDisplayValue("راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.");
        fireEvent.change(promise, { target: { value: "راح نتواصل وياك اليوم حتى نأكد الطلب." } });
        const next = onChange.mock.calls[0][0] as SectionInstance;
        // The English the store was seeded with promised a call; it saves as
        // today's words too, and the Kurdish the old seed never had is today's.
        expect(next.base.call_promise_i18n).toEqual({
            ar: "راح نتواصل وياك اليوم حتى نأكد الطلب.",
            en: "We'll contact you on your number to confirm your order and address before it ships.",
            ku: "پێش ناردنی، لەسەر ژمارەکەت پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوەی داواکاری و ناونیشانەکە.",
        });
        // Every other field saves today's words: no old formal line and no
        // "inspect, then pay" step comes back with the edit.
        expect(next.base.eyebrow_i18n).toEqual({ ar: "طلبك وصلنا", en: "We have your order", ku: "داواکارییەکەتمان پێ گەیشت" });
        const saved = JSON.stringify(next.base);
        for (const old of ["تم استلام طلبك", "ماذا يحدث الآن", "افحص طلبك", "تواصل معنا عبر واتساب", "متابعة التسوّق"]) {
            expect(saved).not.toContain(old);
        }
        expect(saved).toContain("تدفع نقداً للمندوب، وما تدفع شي قبلها.");
    });

    it("the checkout shows no free-inspection line and no seeded pill, and an edit cannot bring them back", () => {
        const onChange = renderSeeded(seededBefore("checkout_form", SEEDED_CHECKOUT_COPY));
        expect(screen.queryByDisplayValue(SEEDED_CHECKOUT_COPY.reassurance_text_i18n.ar)).toBeNull();
        expect(screen.queryByDisplayValue(SEEDED_CHECKOUT_COPY.call_promise_i18n.ar)).toBeNull();
        for (const pill of SEEDED_CHECKOUT_COPY.trust_pills) {
            expect(screen.queryByDisplayValue(pill.label_i18n.ar)).toBeNull();
        }
        const note = screen.getByDisplayValue("ما تدفع شي هسه، تدفع للمندوب لما يوصلك الطلب.");
        fireEvent.change(note, { target: { value: "ما تدفع شي هسه." } });
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.base.call_promise_note_i18n).toEqual({
            ar: "ما تدفع شي هسه.",
            en: "Nothing to pay now. You pay the courier when your order arrives.",
            ku: "ئێستا هیچ نادەیت، کاتێک داواکارییەکەت گەیشت پارە بە گەیەنەر دەدەیت.",
        });
        expect(next.base.call_promise_i18n).toEqual({
            ar: "راح نتواصل وياك حتى نأكد طلبك",
            en: "We'll contact you to confirm your order",
            ku: "بۆ پشتڕاستکردنەوە پەیوەندیت پێوە دەکەین",
        });
        expect(next.base.trust_pills).toEqual([]);
        expect(JSON.stringify(next.base)).not.toMatch(/فحص مجاني|Free inspection|طلب آمن|Secure order|موثّق|Verified seller/);
    });

    it("the product order form shows no seeded guarantee chip, and an edit saves cash on delivery alone", () => {
        const onChange = renderSeeded(seededBefore("pdp_direct_order", SEEDED_ORDER_FORM_COPY));
        for (const chip of SEEDED_ORDER_FORM_COPY.trust_chips.slice(1)) {
            expect(screen.queryByDisplayValue(chip.label_i18n.ar)).toBeNull();
        }
        fireEvent.change(screen.getByDisplayValue("اختار الكمية"), { target: { value: "شكد قطعة تريد؟" } });
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.base.trust_chips).toEqual([SEEDED_ORDER_FORM_COPY.trust_chips[0]]);
    });

    it("the cart shows the words shoppers see, and an edit saves those, not the old copy", () => {
        const onChange = renderSeeded(seededBefore("cart_summary", SEEDED_CART_SUMMARY_COPY));
        expect(screen.queryByDisplayValue(SEEDED_CART_SUMMARY_COPY.checkout_label_i18n.ar)).toBeNull();
        fireEvent.change(screen.getByDisplayValue("كمّل طلبك"), { target: { value: "كمّل الطلب" } });
        const next = onChange.mock.calls[0][0] as SectionInstance;
        // The English the store was seeded with saves as today's words too,
        // and the Kurdish the old seed never had is today's as well.
        expect(next.base.checkout_label_i18n).toEqual({
            ar: "كمّل الطلب",
            en: "Finish your order",
            ku: "داواکارییەکەت تەواو بکە",
        });
        cleanup();

        renderSeeded(seededBefore("cart_line_items", SEEDED_CART_LINES_COPY));
        expect(screen.queryByDisplayValue(SEEDED_CART_LINES_COPY.empty_state_message_i18n.ar)).toBeNull();
        expect(screen.getByDisplayValue("ماكو شي بسلتك.")).toBeTruthy();
        cleanup();

        renderSeeded(seededBefore("sticky_cta_bar", SEEDED_STICKY_BAR_COPY));
        expect(screen.queryByDisplayValue(SEEDED_STICKY_BAR_COPY.primary_label_i18n.ar)).toBeNull();
        expect(screen.getByDisplayValue("كمّل طلبك")).toBeTruthy();
    });

    it("text the merchant wrote shows and saves as they wrote it", () => {
        const own = { ar: "نتصل بيك خلال ساعة", en: "We call within the hour" };
        const onChange = renderSeeded(seededBefore("order_confirmation", { ...SEEDED_THANK_YOU_COPY, call_promise_i18n: own }));
        fireEvent.change(screen.getByDisplayValue(own.ar), { target: { value: `${own.ar}!` } });
        const next = onChange.mock.calls[0][0] as SectionInstance;
        expect(next.base.call_promise_i18n).toEqual({ ar: `${own.ar}!`, en: own.en });
    });
});
