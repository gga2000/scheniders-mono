import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";

/**
 * What a merchant reads when something did not work: plain words, and what to
 * do next. A new text that breaks this fails here, with its key.
 */
const { ar } = translations;

/** Names of a state (a refund's, a parcel's) and sentences that quote one, not error messages. */
const STATE_NAMES = new Set([
    "orders.status.refund_failed",
    "orders.status.refundFailed",
    "reports.status.refund_failed",
    "orders.card.refundFailed",
    "orderDetail.refundFailed",
    "finances.refundsTab.status.failed",
    "orders.history.refund.failed",
    "deliveryImport.opt.refundFailed",
    "orders.primeQueue.fix.tip",
    "orders.card.attn.reply_deliver_again.tip",
]);

/** A sentence that asks for something, or says what still works or that nothing changed. */
const NEXT_STEP = /جرّب|حدّث|راجع|اختار|تأكد|افتح|اضغط|اكتب|اربط|دز|انتظر|كلّم|تواصل|شوف|شيل|خلّي|سجّل|اطلب|حدّد|حددها|سوّي|ضيف|غيّر|صغّر|كبّر|نزّل|انسخ|ادخل|بدّل|اشحن|تكدر|لازم/;
const COULD_NOT = /ما كدرنا|ما نجح|ما انحفظ/;

function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sources(path);
        return /\.tsx?$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name) ? [path] : [];
    });
}

describe("error wording", () => {
    it("never says «فشل» or a bare «صار خطأ»", () => {
        const bad = Object.entries(ar).filter(([key, text]) => /فشل|صار خطأ|خطأ مو معروف/.test(text) && !STATE_NAMES.has(key));
        expect(bad).toEqual([]);
    });

    it("an error shown alone says what to do next", () => {
        const root = join(__dirname, "..");
        const alone = new Set<string>();
        for (const dir of ["app", "components", "hooks"]) {
            for (const path of sources(join(root, dir))) {
                for (const match of readFileSync(path, "utf8").matchAll(/toast\.error\(\s*t\(\s*"([^"]+)"(?:,\s*"[^"]*")?\s*\)\s*\)/g)) alone.add(match[1]);
            }
        }
        expect(alone.size).toBeGreaterThan(50);
        const bad = [...alone].filter((key) => COULD_NOT.test(ar[key] ?? "") && !NEXT_STEP.test(ar[key].replace(COULD_NOT, "")));
        expect(bad.map((key) => [key, ar[key]])).toEqual([]);
    });
});
