import { describe, expect, it } from "vitest";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";
import { CHECK_COPY, CHECK_PASSED_COPY, checkCopyFixLabel, checkCopyMessage } from "@/lib/health-check-copy";

describe("health check copy", () => {
    it("every check with failure copy also says what it confirms when it passes", () => {
        const missing = Object.keys(CHECK_COPY).filter((id) => !CHECK_PASSED_COPY[id]?.ar);
        expect(missing).toEqual([]);
    });

    it("every check the engine runs has both copies", () => {
        const ids = runHealthChecks(emptyStoreConfigV2()).checks.map((c) => c.id);
        const missing = ids.filter((id) => !CHECK_COPY[id] || !CHECK_PASSED_COPY[id]);
        expect(missing).toEqual([]);
    });
});

describe("health check copy — a policy page with no section", () => {
    const POLICY_CHECKS = [
        "privacy_policy_has_content",
        "shipping_policy_has_content",
        "returns_policy_has_content",
        "terms_has_content",
    ];

    it("asks for the «Policy content» section the picker lists, not for a review", () => {
        // Every policy page of the empty config has no sections.
        const checks = runHealthChecks(emptyStoreConfigV2()).checks.filter((c) => POLICY_CHECKS.includes(c.id));
        expect(checks).toHaveLength(4);
        for (const check of checks) {
            expect(check.status).toBe("warn");
            expect(check.fix_action?.go_to).toMatchObject({ kind: "page", open: "add_section" });
            const say = (locale: "ar" | "en" | "ku") => ({
                message: checkCopyMessage(check.id, check.message, locale, check.status, check.reason),
                fix: checkCopyFixLabel(check.id, check.fix_action?.label, locale, check.status, check.reason),
            });
            expect(say("ar").message, check.id).toContain("ما بيها قسم «محتوى السياسة»");
            expect(say("ar").fix, check.id).toBe("ضيف قسم السياسة");
            expect(say("en").message, check.id).toContain("has no «Policy content» section");
            expect(say("en").fix, check.id).toBe("Add policy section");
            expect(say("ku").message, check.id).toContain("«Policy content»");
            expect(say("ku").fix, check.id).toBe("بەشی سیاسەت زیاد بکە");
        }
    });

    it("keeps the review words for a policy section nobody read yet", () => {
        const cfg = emptyStoreConfigV2();
        const page = cfg.pages.find((p) => p.page_id === "policy_shipping");
        if (!page) throw new Error("no shipping policy page in the empty config");
        page.sections = [{ id: "p1", type: "policy_content", enabled: true, base: { heading_i18n: {}, body_md_i18n: {} } }];
        const check = runHealthChecks(cfg).checks.find((c) => c.id === "shipping_policy_has_content");
        if (!check) throw new Error("no shipping policy check");
        expect(check.status).toBe("warn");
        expect(checkCopyMessage(check.id, check.message, "ar", check.status, check.reason)).toBe(
            "سياسة الشحن مكتوبة من إعدادات متجرك، وبعدك ما قريتها.",
        );
        expect(checkCopyFixLabel(check.id, check.fix_action?.label, "ar", check.status, check.reason)).toBe("راجع سياسة الشحن");
    });
});
