import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/supabase";
import { formatLabelDate, formatLabelPhone, generateDispatchLabelHTML, LABEL_LIST_MAX, labelCash, labelProductList, labelReceiptNumber } from "./dispatch-label";

describe("labelReceiptNumber", () => {
    it("matches the number the courier file sends", () => {
        expect(labelReceiptNumber("RTN-4030-1")).toBe("4030");
        expect(labelReceiptNumber("RPL-3902-2")).toBe("3902");
        expect(labelReceiptNumber("CHK-89922656")).toBe("89922656");
        expect(labelReceiptNumber("LF-5340-001")).toBe("5340");
        expect(labelReceiptNumber("122658090")).toBe("122658090");
    });
});

const order = (over: Partial<Order> = {}): Order =>
    ({
        id: "o1",
        order_id: "122658090",
        customer_name: "حسن مرتضى",
        phone: "+9647827008326",
        secondary_phone: "07827008306",
        city: "البصرة",
        address_details: "ابي الخصيب - حي العسكري - قرب اسواق عبدالله",
        items: [{ name: "انفوي", quantity: 1, price: 34750 }],
        price: 34750,
        delivery_fee: 0,
        payment_status: "cod",
        notes: "",
        created_at: "2026-10-30T05:46:00Z",
        is_return: false,
        is_replacement: false,
        ...over,
    }) as unknown as Order;

describe("formatLabelPhone", () => {
    it("groups Iraqi mobiles 4-3-4 from any prefix", () => {
        expect(formatLabelPhone("+9647827008326")).toBe("0782 700 8326");
        expect(formatLabelPhone("7827008326")).toBe("0782 700 8326");
        expect(formatLabelPhone("0782-700-8326")).toBe("0782 700 8326");
    });
    it("leaves other numbers as digits", () => {
        expect(formatLabelPhone("12345")).toBe("12345");
        expect(formatLabelPhone(null)).toBe("");
    });
});

describe("formatLabelDate", () => {
    it("prints Baghdad time", () => {
        expect(formatLabelDate("2026-10-30T05:46:00Z")).toBe("30.10.2026 08:46");
        expect(formatLabelDate("2026-10-30T22:10:00Z")).toBe("31.10.2026 01:10");
    });
});

describe("labelCash", () => {
    it("collects price plus delivery on a normal order", () => {
        expect(labelCash(order({ price: 34750, delivery_fee: 5000 }))).toEqual({ label: "استلم نقداً", amount: 39750 });
    });
    it("says prepaid when nothing is collected", () => {
        expect(labelCash(order({ payment_status: "paid" }))).toEqual({ label: "مدفوع مسبقاً", amount: 0 });
    });
    it("pays the customer on a refund", () => {
        expect(labelCash(order({ is_return: true, price: -20000, delivery_fee: 0 }))).toEqual({ label: "ادفع للزبون", amount: 20000 });
    });
    it("follows the sign on a replacement", () => {
        expect(labelCash(order({ is_replacement: true, price: -5000 })).label).toBe("ادفع للزبون");
        expect(labelCash(order({ is_replacement: true, price: 5000 })).label).toBe("استلم نقداً");
    });
});

describe("generateDispatchLabelHTML", () => {
    it("addresses a gift to its receiver and never prints the sender's number", () => {
        const html = generateDispatchLabelHTML(
            order({ is_gift: true, recipient_name: "سارة", recipient_phone: "07803334444", payer: "sender", secondary_phone: "07827008306" }),
            { showBarcode: false },
        );
        expect(html).toContain("اسم المستلم");
        expect(html).toContain("سارة");
        expect(html).toContain("0780 333 4444");
        expect(html).not.toContain("احتياط");
    });

    it("escapes customer text", () => {
        const html = generateDispatchLabelHTML(
            order({ customer_name: '<img src=x onerror="alert(1)">', notes: "<b>x</b>", address_details: "a & b" }),
            { showBarcode: true }
        );
        expect(html).not.toContain("<img src=x");
        expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
        expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
        expect(html).toContain("a &amp; b");
    });
    it("shows the fragile tape, grouped phones and the barcode", () => {
        const html = generateDispatchLabelHTML(order(), { showBarcode: true, fragileWarning: true, noOpen: { text: "يمنع فتح الطرد منعاً باتاً", subtext: "" } });
        expect(html).toContain("قابل للكسر · يُحمل بعناية");
        expect(html).toContain("0782 700 8326");
        expect(html).toContain("0782 700 8306");
        expect(html).toContain("34,750");
        expect(html).toContain('aria-label="122658090"');
    });
    it("prints the size or colour so the packer picks the right one", () => {
        const html = generateDispatchLabelHTML(
            order({ items: [{ name: "قميص", variant_name: "XL / أبيض", quantity: 2, price: 20000 }] }),
            { showBarcode: false },
        );
        expect(html).toContain("قميص (XL / أبيض) × 2");
    });
    it("leaves out the backup phone, notes and barcode when absent", () => {
        const html = generateDispatchLabelHTML(order({ secondary_phone: undefined, notes: "" }), { showBarcode: false });
        expect(html).not.toContain("احتياط");
        expect(html).not.toContain("dl-notes");
        expect(html).not.toContain("dl-bc");
    });
    it("puts رقم الوصل over the order number, beside a large QR", () => {
        const html = generateDispatchLabelHTML(order(), { showBarcode: true });
        expect(html).toContain("رقم الوصل");
        expect(html).toMatch(/class="dl-qr"><svg[^>]*width="19\.05mm"/);
    });
    it("shows the Prime logo only when the courier logo is on", () => {
        expect(generateDispatchLabelHTML(order(), { showBarcode: true, courierLogo: { show: true } })).toContain('class="dl-courier dl-prime"');
        expect(generateDispatchLabelHTML(order(), { showBarcode: true, courierLogo: { show: false } })).not.toContain("dl-courier");
    });
    // Ali 2026-11-26: a parcel that is not going with Prime must not carry the Prime logo.
    it("drops the Prime logo from an order handed to another courier", () => {
        const prime = { showBarcode: true, courierLogo: { show: true } };
        expect(generateDispatchLabelHTML(order({ delivery_company: "waseet" }), prime)).not.toContain("dl-prime");
        expect(generateDispatchLabelHTML(order({ courier_name: "كويك" }), prime)).not.toContain("dl-prime");
        expect(generateDispatchLabelHTML(order({ delivery_company: "prime" }), prime)).toContain("dl-prime");
    });
});

describe("refund and replacement labels", () => {
    const refund = order({ id: "r1", order_id: "RTN-4030-1", is_return: true, price: -36750, delivery_fee: 5000, items: [{ name: "فيوجن", quantity: 1, price: 36750 }] } as Partial<Order>);
    it("prints the courier's digits-only number and pays the customer from an outlined box", () => {
        const html = generateDispatchLabelHTML(refund, { showBarcode: true });
        expect(html).toContain('aria-label="4030"');
        expect(html).not.toContain("RTN");
        expect(html).toContain("استرجاع");
        expect(html).toContain('class="dl-cod dl-cod-out"');
        expect(html).toContain("31,750");
        expect(html).toContain("لا تستلم مبلغاً");
    });
    it("lists what to take back and the original order", () => {
        const html = generateDispatchLabelHTML(refund, { showBarcode: true, pickup: { originalOrderNumber: "7616", items: [{ name: "فيوجن", qty: 1 }] } });
        expect(html).toContain("استلم من الزبون");
        expect(html).toContain('عن <bdi dir="ltr">#7616</bdi>');
    });
    it("says nothing comes back when the customer keeps the item", () => {
        const html = generateDispatchLabelHTML(refund, { showBarcode: true, pickup: { originalOrderNumber: "7616", items: [] } });
        expect(html).toContain("لا شيء — الزبون يحتفظ بالمنتج");
    });
    it("shows both directions on a replacement, with a fallback for old orders", () => {
        const rpl = order({ order_id: "RPL-3902-1", is_replacement: true, price: 7000, delivery_fee: 5000, items: [{ name: "فيوجن", quantity: 1, price: 36750 }] } as Partial<Order>);
        const withPickup = generateDispatchLabelHTML(rpl, { showBarcode: true, pickup: { originalOrderNumber: null, items: [{ name: "انفوي", qty: 2 }] } });
        expect(withPickup).toContain("سلّم للزبون");
        expect(withPickup).toContain("انفوي × 2");
        expect(withPickup).toContain("12,000");
        expect(withPickup).not.toContain("dl-cod-out");
        expect(generateDispatchLabelHTML(rpl, { showBarcode: true })).toContain("المنتج القديم (حسب الطلب الأصلي)");
    });
    it("tightens long orders so the barcode keeps its space", () => {
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).not.toContain("dl-dense");
        expect(generateDispatchLabelHTML(order({ notes: "اتصل قبل الوصول" }), { showBarcode: true })).toContain("dl-dense");
        expect(generateDispatchLabelHTML(order({ address_details: "ح".repeat(80) }), { showBarcode: true })).toContain("dl-dense");
    });
});

describe("do not open the parcel", () => {
    const WARNING = "يمنع فتح الطرد منعاً باتاً";
    const sealedShop = { showBarcode: true, noOpen: { text: WARNING, subtext: "" } };

    it("is on every parcel a shop that switched it on sends to a customer, replacements included", () => {
        expect(generateDispatchLabelHTML(order(), sealedShop)).toContain(WARNING);
        expect(generateDispatchLabelHTML(order({ is_replacement: true }), sealedShop)).toContain(WARNING);
    });

    it("is left off refund pickups, where nothing is handed to the customer", () => {
        expect(generateDispatchLabelHTML(order({ is_return: true, price: -20000 }), sealedShop)).not.toContain(WARNING);
    });

    it("stays off a shop that has not switched it on", () => {
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).not.toContain("dl-seal");
    });

    // Ali 2026-11-26: the shop writes both lines; what it types is printed as text, never as markup.
    it("prints the shop's own words, and the small line only when there is one", () => {
        const html = generateDispatchLabelHTML(order(), { showBarcode: true, noOpen: { text: "يمنع فتح العطر <b>", subtext: "الفحص من خلال العينة" } });
        expect(html).toContain("يمنع فتح العطر &lt;b&gt;");
        expect(html).toContain("<span>الفحص من خلال العينة</span>");
        expect(generateDispatchLabelHTML(order(), sealedShop)).not.toContain("dl-seal-t\"><b>" + WARNING + "</b><span>");
    });
});

// Ali 2026-11-16: "handle with care" is for any shop with goods that break.
describe("handle-with-care tape", () => {
    it("is its own switch, apart from the no-opening box", () => {
        const html = generateDispatchLabelHTML(order(), { showBarcode: true, fragileWarning: true });
        expect(html).toContain("قابل للكسر · يُحمل بعناية");
        expect(html).not.toContain("dl-seal");
        expect(generateDispatchLabelHTML(order(), { showBarcode: true, noOpen: { text: "x", subtext: "" } })).not.toContain("قابل للكسر");
    });
});

describe("the shop's own marks", () => {
    // Ali 2026-11-26: a note from the shop to its customer, on every parcel going out.
    it("prints the customer note as text on parcels to the customer, not on refund pickups", () => {
        const withNote = { showBarcode: true, customerNote: "شكراً لثقتك <script>" };
        expect(generateDispatchLabelHTML(order(), withNote)).toContain('<div class="dl-cnote">شكراً لثقتك &lt;script&gt;</div>');
        expect(generateDispatchLabelHTML(order({ is_return: true, price: -20000 }), withNote)).not.toContain("dl-cnote");
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).not.toContain("dl-cnote");
    });


    it("puts the shop logo to the left of the courier logo, with or without one", () => {
        const both = generateDispatchLabelHTML(order(), { showBarcode: true, courierLogo: { show: true }, shopLogo: true });
        expect(both.indexOf("dl-prime")).toBeLessThan(both.indexOf("dl-shop"));
        expect(generateDispatchLabelHTML(order(), { showBarcode: true, shopLogo: true })).toContain("dl-shop");
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).not.toContain("dl-logos");
    });

    // Ali 2026-11-26: the footer names the system, with the Fermi logo.
    it("signs every label with Fermi", () => {
        const html = generateDispatchLabelHTML(order(), { showBarcode: true });
        expect(html).toContain("نظام فيرمي لإدارة الطلبات");
        expect(html).not.toContain("SCHNEIDERS");
    });
});

describe("delivery time", () => {
    it("shows a default window or the customer's exact time next to the city", () => {
        expect(generateDispatchLabelHTML(order({ delivery_slot: "evening" }), { showBarcode: true })).toMatch(/class="dl-dest"><b>[^<]*<\/b><span class="dl-slot"><small>وقت التوصيل<\/small><b>مساءً 4–8<\/b>/);
        expect(generateDispatchLabelHTML(order({ delivery_slot: "16:30" }), { showBarcode: true })).toContain("<b>4:30 م</b>");
    });

    it("stacks the window name over the hours beside an after-sale pill, and shrinks the city", () => {
        const html = generateDispatchLabelHTML(order({ delivery_slot: "morning", is_replacement: true }), { showBarcode: true });
        expect(html).toContain('class="dl-dest dl-dest-tight"');
        expect(html).toContain('<span class="dl-slot"><small>صباحاً</small><b>9–12</b></span>');
    });

    it("is left off when no time was agreed", () => {
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).not.toContain("dl-slot\"");
    });
});

describe("gift", () => {
    it("hides the amount on a cash-on-delivery gift", () => {
        const html = generateDispatchLabelHTML(order({ is_gift: true }), { showBarcode: true });
        expect(html).toContain('class="dl-cod dl-cod-gift"');
        expect(html).toContain("المبلغ في تطبيق المندوب");
        expect(html).not.toContain("34,750");
    });

    it("says prepaid on a paid gift, still with no amount", () => {
        const html = generateDispatchLabelHTML(order({ is_gift: true, payment_status: "prepaid" }), { showBarcode: true });
        expect(html).toContain("مدفوع مسبقاً");
        expect(html).not.toContain("34,750");
    });

    it("keeps the amount on ordinary orders and after-sale gifts", () => {
        expect(generateDispatchLabelHTML(order(), { showBarcode: true })).toContain("34,750");
        expect(generateDispatchLabelHTML(order({ is_gift: true, is_replacement: true }), { showBarcode: true })).not.toContain("dl-cod-gift");
    });
});

describe("labelProductList (many-item orders)", () => {
    const line = (name: string, quantity = 1, variant_name?: string, product_id?: string) => ({ name, quantity, price: 1000, variant_name, product_id });

    it("keeps the one products line for one or two short products", () => {
        expect(labelProductList([line("انفوي")])).toBeNull();
        expect(labelProductList([line("انفوي"), line("فيوجن", 2)])).toBeNull();
    });

    it("lists every product with sizes folded from three products up", () => {
        const html = labelProductList([line("تيشيرت", 1, "M", "p1"), line("تيشيرت", 2, "L", "p1"), line("بنطلون واسع", 1, "L"), line("حذاء رياضي", 1, "42")]) ?? "";
        expect(html).toContain("<i>تيشيرت</i><em>M L×2</em>");
        expect(html).toContain("<b>3</b>");
        expect(html).toContain("<b>5 قطعة</b><span>3 منتج</span>");
    });

    it("says how many more past the last cell", () => {
        const html = labelProductList(Array.from({ length: 9 }, (_, i) => line(`منتج ${i + 1}`))) ?? "";
        expect(html.match(/<span><b>/g)).toHaveLength(LABEL_LIST_MAX - 1);
        expect(html).not.toContain("<em>");
        expect(html).toContain(`+${9 - (LABEL_LIST_MAX - 1)} منتج ثاني`);
    });

    it("escapes product names", () => {
        expect(labelProductList([line("<i>a</i>"), line("b"), line("c")])).toContain("&lt;i&gt;");
    });

    it("prints the list on the label instead of the one line", () => {
        const html = generateDispatchLabelHTML(order({ items: [line("أ"), line("ب"), line("ج")] as unknown as Order["items"] }), { showBarcode: true });
        expect(html).toContain('class="dl-list"');
        expect(html).not.toContain('class="dl-row"');
        expect(html).toContain("dl-dense");
    });
});
