import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/supabase";
import {
    LABEL_FOOTER_TEXT,
    LABEL_FRAGILE_TEXT,
    LABEL_NO_OPEN_TEXT,
    LABEL_RULES,
    LABEL_WARNINGS,
    formatLabelDate,
    formatLabelPhone,
    generateDispatchLabelHTML,
    labelCash,
    labelReceiptNumber,
} from "./dispatch-label";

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
    // Ali 2026-12-16: 12-hour time with AM / PM.
    it("prints Baghdad time on a 12-hour clock", () => {
        expect(formatLabelDate("2026-10-30T05:46:00Z")).toBe("30.10.2026 · 8:46 AM");
        expect(formatLabelDate("2026-10-30T22:10:00Z")).toBe("31.10.2026 · 1:10 AM");
        expect(formatLabelDate("2026-12-15T19:37:00Z")).toBe("15.12.2026 · 10:37 PM");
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
        );
        expect(html).toContain("اسم المستلم");
        expect(html).toContain("سارة");
        expect(html).toContain("0780 333 4444");
        expect(html).not.toContain("احتياط");
    });

    it("escapes customer text", () => {
        const html = generateDispatchLabelHTML(order({ customer_name: '<img src=x onerror="alert(1)">', notes: "<b>x</b>", address_details: "a & b" }));
        expect(html).not.toContain("<img src=x");
        expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
        expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
        expect(html).toContain("a &amp; b");
    });

    it("prints grouped phones and the amount", () => {
        const html = generateDispatchLabelHTML(order());
        expect(html).toContain("0782 700 8326");
        expect(html).toContain("0782 700 8306");
        expect(html).toContain("34,750");
    });

    // Ali 2026-12-16: "remove barcode we only need the qr code".
    it("carries the QR only, no barcode", () => {
        const html = generateDispatchLabelHTML(order());
        expect(html).toMatch(/class="dl-qr"><svg[^>]*width="19\.05mm"/);
        expect(html).not.toContain("dl-bc");
    });

    // Ali 2026-12-16: date and time above the receipt number.
    it("puts the date and time above رقم الوصل and the order number", () => {
        const html = generateDispatchLabelHTML(order());
        const when = html.indexOf('class="dl-when"');
        expect(when).toBeGreaterThan(-1);
        expect(when).toBeLessThan(html.indexOf("رقم الوصل"));
        expect(html).toContain("30.10.2026 · 8:46 AM");
    });

    it("leaves out the backup phone and notes when absent", () => {
        const html = generateDispatchLabelHTML(order({ secondary_phone: undefined, notes: "" }));
        expect(html).not.toContain("احتياط");
        expect(html).not.toContain("dl-notes");
    });

    it("shows the Prime logo only when the courier logo is on", () => {
        expect(generateDispatchLabelHTML(order(), { courierLogo: { show: true } })).toContain('class="dl-courier dl-prime"');
        expect(generateDispatchLabelHTML(order(), { courierLogo: { show: false } })).not.toContain("dl-courier");
    });

    // Ali 2026-11-26: a parcel that is not going with Prime must not carry the Prime logo.
    it("drops the Prime logo from an order handed to another courier", () => {
        const prime = { courierLogo: { show: true } };
        expect(generateDispatchLabelHTML(order({ delivery_company: "waseet" }), prime)).not.toContain("dl-prime");
        expect(generateDispatchLabelHTML(order({ courier_name: "كويك" }), prime)).not.toContain("dl-prime");
        expect(generateDispatchLabelHTML(order({ delivery_company: "prime" }), prime)).toContain("dl-prime");
    });

    // Ali 2026-12-16: the place in the run beside the QR, with an arrow instead of «من».
    it("shows the place in the run beside the QR, and nothing for a run of one", () => {
        const html = generateDispatchLabelHTML(order(), { run: { n: 12, of: 52 } });
        expect(html).toMatch(/class="dl-run"><b>12<\/b><svg[^>]*>.*?<\/svg><b>52<\/b>/);
        expect(html).not.toContain("12 من 52");
        expect(generateDispatchLabelHTML(order(), { run: { n: 1, of: 1 } })).not.toContain("dl-run");
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-logos");
    });
});

describe("product list", () => {
    it("prints one row per product with its count in a box", () => {
        const html = generateDispatchLabelHTML(order({ items: [{ name: "انفوي", quantity: 2, price: 34750 }] }));
        expect(html).toContain('<div class="dl-it"><b class="dl-q">2</b><span class="dl-n">انفوي</span></div>');
    });

    it("folds sizes of one product into a box that is never cut", () => {
        const html = generateDispatchLabelHTML(
            order({
                items: [
                    { name: "قميص", variant_name: "XL", quantity: 2, price: 20000, product_id: "p1" },
                    { name: "قميص", variant_name: "L", quantity: 1, price: 20000, product_id: "p1" },
                ],
            }),
        );
        expect(html).toContain('<b class="dl-q">3</b><span class="dl-n">قميص</span><em class="dl-sz">');
    });

    // Ali 2026-12-16: never "opened", always «اوبن بوكس».
    it("marks a gift-wrapped and an open-box line", () => {
        const html = generateDispatchLabelHTML(
            order({
                items: [
                    { name: "انفوي", quantity: 1, price: 1, gift_wrap: true },
                    { name: "فيوجن", quantity: 1, price: 1, is_open_box: true },
                ],
            }),
        );
        expect(html).toContain("<i>هدية</i>");
        expect(html).toContain("<i>اوبن بوكس</i>");
        expect(html).not.toContain("مفتوحة");
    });

    it("goes two columns from five products and stops at six rows", () => {
        const items = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `منتج ${i + 1}`, quantity: 1, price: 1000, product_id: `p${i}` }));
        expect(generateDispatchLabelHTML(order({ items: items(4) }))).not.toContain("dl-many");
        const five = generateDispatchLabelHTML(order({ items: items(5) }));
        expect(five).toContain("dl-items dl-many");
        expect(five).toContain("dl-dense");
        const nine = generateDispatchLabelHTML(order({ items: items(9) }));
        expect(nine.match(/class="dl-it"/g)).toHaveLength(5);
        expect(nine).toContain("+4 منتج ثاني");
    });

    it("gives product names a second line only while the label has room for it", () => {
        const items = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `منتج ${i + 1}`, quantity: 1, price: 1000, product_id: `p${i}` }));
        const plain = { customer_name: "زينب علي", address_details: "الكرادة", notes: "", secondary_phone: undefined };
        expect(generateDispatchLabelHTML(order({ ...plain, items: items(1) }))).toContain("dl-items dl-two");
        expect(generateDispatchLabelHTML(order({ ...plain, items: items(4) }))).toContain("dl-items dl-two");
        // One long block on a label of three products, or five products, and every name keeps to one line.
        expect(generateDispatchLabelHTML(order({ ...plain, items: items(3), notes: "اتصل قبل" }))).not.toContain("dl-two");
        expect(generateDispatchLabelHTML(order({ ...plain, items: items(5) }))).not.toContain("dl-two");
        const full = { warnings: ["glass"], rule: { kind: "check", text: "افحص", subtext: "" }, customerNote: "شكراً" } as const;
        const busy = order({ ...plain, items: items(1), notes: "اتصل قبل", secondary_phone: "07809876543" });
        expect(generateDispatchLabelHTML(busy, full)).not.toContain("dl-two");
        expect(generateDispatchLabelHTML(busy, { ...full, customerNote: "" })).toContain("dl-two");
    });

    // Orders round 2 (#1890): the shop's note on a line, for the packer.
    it("prints a line's note under it, as text", () => {
        const html = generateDispatchLabelHTML(order({ items: [{ name: "قميص", variant_name: "L", quantity: 1, price: 1, note: "الأسود مو الأزرق <b>" }] }));
        expect(html).toMatch(/<\/div><div class="dl-in"><svg[^>]*>.*?<\/svg><span>الأسود مو الأزرق &lt;b&gt;<\/span><\/div>/);
        expect(html).toContain('<div class="dl-ib"><div class="dl-it">');
        expect(html).toContain('<span class="dl-n">قميص</span><em class="dl-sz">L</em>');
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-in");
    });

    // Ali 2026-12-16: no piece count anywhere.
    it("prints no piece count", () => {
        const html = generateDispatchLabelHTML(order({ items: [{ name: "انفوي", quantity: 3, price: 1 }] }));
        expect(html).not.toContain("عدد القطع");
        expect(html).not.toContain("قطعة");
    });
});

describe("the shop line", () => {
    const shop = { name: "عطور شنايدرز", phone: "07801234567" };

    it("names the shop with its support number beside the list", () => {
        const html = generateDispatchLabelHTML(order(), { shop });
        expect(html).toContain('<div class="dl-shopc"><div class="dl-si"><b>عطور شنايدرز</b>');
        expect(html).toContain("0780 123 4567");
        expect(html.indexOf("dl-list")).toBeLessThan(html.indexOf("dl-shopc"));
    });

    // Ali 2026-12-16: the merchant can hide their number.
    it("prints the name alone when the number is hidden", () => {
        const html = generateDispatchLabelHTML(order(), { shop: { name: "عطور", phone: "" } });
        expect(html).toContain("<b>عطور</b></div>");
        expect(html).not.toContain("dl-sp");
    });

    it("uses the logo when there is one, else the first letter", () => {
        expect(generateDispatchLabelHTML(order(), { shop, shopLogo: true })).toContain('class="dl-shop"');
        expect(generateDispatchLabelHTML(order(), { shop })).toContain('<span class="dl-mono">ع</span>');
    });

    it("is left off when the shop switched it off", () => {
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-shopc");
    });

    it("escapes the shop's own text", () => {
        expect(generateDispatchLabelHTML(order(), { shop: { name: "<b>x", phone: "" } })).toContain("&lt;b&gt;x");
    });
});

describe("warning tape", () => {
    it("keeps today's tape when glass is the only warning", () => {
        const html = generateDispatchLabelHTML(order(), { warnings: ["glass"] });
        expect(html).toContain(LABEL_FRAGILE_TEXT);
        expect(html).not.toContain("dl-tape-n");
    });

    it("prints up to three picked warnings, in order", () => {
        const html = generateDispatchLabelHTML(order(), { warnings: ["cool", "up", "liquid", "heavy"] });
        expect(html).toContain("dl-tape dl-tape-n");
        const at = (k: keyof typeof LABEL_WARNINGS) => html.indexOf(LABEL_WARNINGS[k].words);
        expect(at("cool")).toBeGreaterThan(-1);
        expect(at("cool")).toBeLessThan(at("up"));
        expect(at("up")).toBeLessThan(at("liquid"));
        expect(at("heavy")).toBe(-1);
    });

    it("prints the shop's own words as text", () => {
        const html = generateDispatchLabelHTML(order(), { warnings: ["own"], ownWarning: "<b>حار" });
        expect(html).toContain("&lt;b&gt;حار");
    });

    it("has no tape when nothing is picked", () => {
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-tape");
    });
});

describe("rule box", () => {
    it("prints the shop's rule with its small line only when there is one", () => {
        const html = generateDispatchLabelHTML(order(), { rule: { kind: "noopen", text: "يمنع فتح العطر <b>", subtext: "الفحص من خلال العينة" } });
        expect(html).toContain("يمنع فتح العطر &lt;b&gt;");
        expect(html).toContain("<span>الفحص من خلال العينة</span>");
        expect(generateDispatchLabelHTML(order(), { rule: { kind: "noopen", text: LABEL_NO_OPEN_TEXT, subtext: "" } })).not.toContain(
            `<b>${LABEL_NO_OPEN_TEXT}</b><span>`,
        );
    });

    it("works for every kind, not only perfume", () => {
        for (const kind of ["noopen", "check", "tryon", "pay", "own"] as const) {
            const html = generateDispatchLabelHTML(order(), { rule: { kind, text: LABEL_RULES[kind].text || "قاعدة المتجر", subtext: "" } });
            expect(html).toContain("dl-seal");
        }
    });

    it("stays off a shop that has not switched it on", () => {
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-seal");
    });

    it("is left off refund and replacement labels, tape too", () => {
        const sealed = { warnings: ["glass" as const], rule: { kind: "noopen" as const, text: LABEL_NO_OPEN_TEXT, subtext: "" } };
        for (const o of [order({ is_replacement: true }), order({ is_return: true, price: -20000 })]) {
            const html = generateDispatchLabelHTML(o, sealed);
            expect(html).not.toContain("dl-seal");
            expect(html).not.toContain("dl-tape");
        }
    });
});

// Ali 2026-12-16: refund and replacement labels look different and say what to take and what to give.
describe("refund and replacement labels", () => {
    const refund = order({ id: "r1", order_id: "RTN-4030-1", is_return: true, price: -36750, delivery_fee: 5000, items: [{ name: "فيوجن", quantity: 1, price: 36750 }] } as Partial<Order>);

    it("prints the digits-only number, its own look and pays the customer", () => {
        const html = generateDispatchLabelHTML(refund);
        expect(html).toContain('<div class="dl-oid">4030</div>');
        expect(html).not.toContain("RTN");
        expect(html).toContain("dispatch-label dl-dense dl-after");
        expect(html).toContain("<b>استرجاع</b>");
        expect(html).toContain('class="dl-cod dl-cod-out"');
        expect(html).toContain("لا تستلم مبلغاً");
    });

    it("takes back first, then pays, with the original order number under the tag", () => {
        const html = generateDispatchLabelHTML(refund, { pickup: { originalOrderNumber: "7616", items: [{ name: "فيوجن", qty: 1 }] } });
        const take = html.indexOf("استلم من الزبون");
        expect(take).toBeGreaterThan(-1);
        expect(take).toBeLessThan(html.indexOf("ادفع للزبون"));
        expect(html).toContain('<span class="dl-money">31,750</span>');
        expect(html).toContain('عن <bdi dir="ltr">#7616</bdi>');
    });

    it("says nothing comes back when the customer keeps the item", () => {
        const html = generateDispatchLabelHTML(refund, { pickup: { originalOrderNumber: "7616", items: [] } });
        expect(html).toContain("لا شيء، الزبون يحتفظ بالمنتج");
    });

    it("shows both directions on a replacement, with a fallback for old orders", () => {
        const rpl = order({ order_id: "RPL-3902-1", is_replacement: true, price: 7000, delivery_fee: 5000, items: [{ name: "فيوجن", quantity: 1, price: 36750 }] } as Partial<Order>);
        const withPickup = generateDispatchLabelHTML(rpl, { pickup: { originalOrderNumber: null, items: [{ name: "انفوي", qty: 2 }] } });
        expect(withPickup).toContain("<b>استبدال</b>");
        expect(withPickup.indexOf("استلم من الزبون")).toBeLessThan(withPickup.indexOf("سلّم للزبون"));
        expect(withPickup).toContain("انفوي × 2");
        expect(withPickup).toContain("12,000");
        expect(withPickup).not.toContain("dl-cod-out");
        expect(generateDispatchLabelHTML(rpl)).toContain("المنتج القديم (حسب الطلب الأصلي)");
    });

    it("has no product list (the steps say it)", () => {
        expect(generateDispatchLabelHTML(refund)).not.toContain("dl-list");
    });

    it("tightens long orders", () => {
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-dense");
        expect(generateDispatchLabelHTML(order({ notes: "اتصل قبل الوصول" }))).toContain("dl-dense");
        expect(generateDispatchLabelHTML(order({ address_details: "ح".repeat(80) }))).toContain("dl-dense");
    });
});

describe("the shop's own marks", () => {
    // Ali 2026-11-26: a note from the shop to its customer, on every parcel going out.
    it("prints the customer note as text on parcels to the customer, not on refund pickups", () => {
        const withNote = { customerNote: "شكراً لثقتك <script>" };
        expect(generateDispatchLabelHTML(order(), withNote)).toContain('<div class="dl-cnote">شكراً لثقتك &lt;script&gt;</div>');
        expect(generateDispatchLabelHTML(order({ is_return: true, price: -20000 }), withNote)).not.toContain("dl-cnote");
        expect(generateDispatchLabelHTML(order())).not.toContain("dl-cnote");
    });

    // Ali 2026-12-16: footer B, the Fermi mark between two lines with the system name under it.
    it("signs every label with the Fermi mark between two lines", () => {
        const html = generateDispatchLabelHTML(order());
        expect(html).toMatch(new RegExp(`<div class="dl-meta"><i></i><span class="dl-brand"><svg[\\s\\S]*?</svg><small>${LABEL_FOOTER_TEXT}</small></span><i></i></div>`));
        expect(html).not.toContain("SCHNEIDERS");
    });
});

describe("delivery time", () => {
    it("shows a default window or the customer's exact time next to the city", () => {
        expect(generateDispatchLabelHTML(order({ delivery_slot: "evening" }))).toMatch(/class="dl-dest"><b>[^<]*<\/b><span class="dl-slot"><small>وقت التوصيل<\/small><b>مساءً 4–8<\/b>/);
        expect(generateDispatchLabelHTML(order({ delivery_slot: "16:30" }))).toContain("<b>4:30 م</b>");
    });

    it("stacks the window name over the hours beside an after-sale tag, and shrinks the city", () => {
        const html = generateDispatchLabelHTML(order({ delivery_slot: "morning", is_replacement: true }));
        expect(html).toContain('class="dl-dest dl-dest-tight"');
        expect(html).toContain('<span class="dl-slot"><small>صباحاً</small><b>9–12</b></span>');
    });

    it("is left off when no time was agreed", () => {
        expect(generateDispatchLabelHTML(order())).not.toContain('dl-slot"');
    });
});

describe("gift", () => {
    it("hides the amount on a cash-on-delivery gift", () => {
        const html = generateDispatchLabelHTML(order({ is_gift: true }));
        expect(html).toContain('class="dl-cod dl-cod-gift"');
        expect(html).toContain("المبلغ في تطبيق المندوب");
        expect(html).not.toContain("34,750");
    });

    it("says prepaid on a paid gift, still with no amount", () => {
        const html = generateDispatchLabelHTML(order({ is_gift: true, payment_status: "prepaid" }));
        expect(html).toContain("مدفوع مسبقاً");
        expect(html).not.toContain("34,750");
    });

    it("keeps the amount on ordinary orders and after-sale gifts", () => {
        expect(generateDispatchLabelHTML(order())).toContain("34,750");
        expect(generateDispatchLabelHTML(order({ is_gift: true, is_replacement: true }))).not.toContain("dl-cod-gift");
    });
});
