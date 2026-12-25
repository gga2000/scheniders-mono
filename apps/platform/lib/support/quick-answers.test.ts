import { describe, expect, it } from "vitest";
import { STRINGS } from "@/lib/editor-i18n";
import { translations } from "@/lib/i18n";
import { foldText, matchQuickAnswers, QUICK_ANSWERS } from "./quick-answers";

const ids = (draft: string) => matchQuickAnswers(draft).map((qa) => qa.id);

describe("foldText", () => {
    it("lets different spellings of the same Arabic word meet", () => {
        expect(foldText("أضافة")).toBe(foldText("اضافه"));
        expect(foldText("مُنتَج")).toBe("منتج");
        expect(foldText("  Top   UP ")).toBe("top up");
    });
});

describe("matchQuickAnswers", () => {
    it("finds the answer for the way merchants write", () => {
        expect(ids("شلون اشحن المحفظة")[0]).toBe("wallet_topup");
        expect(ids("ليش انخصم رصيدي")[0]).toBe("wallet_charges");
        expect(ids("أريد أضيف منتج جديد")[0]).toBe("add_product");
        expect(ids("كيف اطبع الملصقات")[0]).toBe("print_labels");
        expect(ids("زبون مزعج اريد احظره")[0]).toBe("blacklist");
        expect(ids("how do I add a staff member")[0]).toBe("team");
        expect(ids("اريد توصلني رسالة واتساب من يجي طلب")[0]).toBe("order_alerts");
        expect(ids("اريد اغير اسباب الرفض")[0]).toBe("order_reasons");
        expect(ids("وين اشوف الزبائن")[0]).toBe("customers");
        expect(ids("وين اشوف المبيعات")[0]).toBe("reports");
        expect(ids("شلون اسوي استرجاع")[0]).toBe("refund");
        expect(ids("وصلني راجع شسوي بيه")[0]).toBe("returns_desk");
        expect(ids("اريد ازيد كل الاسعار")[0]).toBe("bulk_price");
        expect(ids("دز رسالة لكل الزباين")[0]).toBe("broadcast");
        expect(ids("رسالة للزباين عن خصم")[0]).toBe("broadcast");
        expect(ids("اريد اسوي عرض جديد")[0]).toBe("offers");
        expect(ids("شلون اضيف طلب جديد")[0]).toBe("new_order");
        expect(ids("شلون أغيّر سعر التوصيل؟")[0]).toBe("delivery_fees");
        expect(ids("اجور التوصيل للمحافظات")[0]).toBe("delivery_fees");
        expect(ids("وين الكى رابط الموقع")[0]).toBe("store_link");
        expect(ids("اخفي منتج من الموقع")[0]).toBe("hide_product");
        expect(ids("اضيف قياسات للمنتج")[0]).toBe("sizes");
        expect(ids("شلون اعدل الطلب")[0]).toBe("edit_order");
        expect(ids("اريد احذف الطلب")[0]).toBe("delete_order");
        expect(ids("اريد احذف منتج")[0]).toBe("delete_product");
        expect(ids("شلون انزل الطلبات اكسل")[0]).toBe("export_orders");
        expect(ids("شلون ادز الطلبات لبرايم")[0]).toBe("prime");
        expect(ids("اريد اغير حالة الطلب")[0]).toBe("order_status");
        expect(ids("اريد الغي الاشتراك")[0]).toBe("stop_renewal");
        expect(ids("شلون اوكف التجديد")[0]).toBe("stop_renewal");
        expect(ids("شكد الاشتراك بالشهر")[0]).toBe("wallet_charges");
    });

    it("shows nothing for a letter or for words it has no answer to", () => {
        expect(ids("ش")).toEqual([]);
        expect(ids("مرحبا")).toEqual([]);
    });

    it("never offers more than three", () => {
        expect(matchQuickAnswers("طلب منتج متجر طباعه محفظه موظف").length).toBeLessThanOrEqual(3);
    });

    it("keeps its search words folded, so a typed word can always meet them", () => {
        for (const qa of QUICK_ANSWERS) {
            for (const word of qa.words) expect(foldText(word)).toBe(word);
        }
    });

    it("names only pages and buttons that are on a screen", () => {
        const inEditor = Object.values(STRINGS).flatMap((area) => Object.values(area)).map((words) => words.ar);
        const onScreen = new Set([...Object.values(translations.ar), ...inEditor]);
        for (const { id, answer } of QUICK_ANSWERS) {
            for (const [, name] of answer.ar.matchAll(/«([^»]+)»/g)) expect(onScreen.has(name), `${id}: «${name}»`).toBe(true);
        }
    });

    it("sends every answer to a page inside the app", () => {
        for (const qa of QUICK_ANSWERS) expect(qa.href.startsWith("/")).toBe(true);
    });
});
