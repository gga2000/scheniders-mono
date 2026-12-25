import { describe, expect, it } from "vitest";
import {
    baghdadDayOffset,
    buildWaView,
    collectOrderWhatsApp,
    quietDots,
    quietLineOf,
    stepDots,
    waFailureOf,
    type StatusChangeRow,
    type WaAutoSend,
    type WaLogRow,
    type WaOrder,
} from "./whatsapp-steps";

const ORDER_ID = "0b6f7c1e-0000-4000-8000-000000000001";
const AUTO: WaAutoSend = {
    enabled: true,
    reminders: true,
    reminderDelayHours: 6,
    discounts: true,
    discountDelayHours: 4,
    window: { start_hour: 10, end_hour: 20 },
    discountPercent: 10,
};

function order(overrides: Partial<WaOrder> = {}): WaOrder {
    return { id: ORDER_ID, status: "contacted", created_at: "2026-12-06T05:51:00.000Z", contact_count: 1, ...overrides };
}

let seq = 0;
function row(overrides: Partial<WaLogRow>): WaLogRow {
    seq += 1;
    return {
        id: `row-${seq}`,
        order_uuid: ORDER_ID,
        created_at: "2026-12-06T05:51:00.000Z",
        template_name: "cod_order_confirm_v3",
        direction: "outbound",
        status: "sent",
        interakt_message_id: null,
        recipient_type: null,
        source: "dispatch-event",
        sent_by: null,
        button: null,
        reply_text: null,
        reason: null,
        error: null,
        ...overrides,
    };
}

/** An outbound send plus its receipts. */
function send(id: string, template: string, at: string, receipts: Array<[string, string]>, extra: Partial<WaLogRow> = {}): WaLogRow[] {
    return [
        row({ interakt_message_id: id, template_name: template, created_at: at, ...extra }),
        ...receipts.map(([status, when]) =>
            row({ direction: "status_update", status, interakt_message_id: id, template_name: template, created_at: when, source: null }),
        ),
    ];
}

const confirmation = (receipts: Array<[string, string]> = [["sent", "2026-12-06T05:51:02.000Z"], ["delivered", "2026-12-06T05:51:04.000Z"]]) =>
    send("m-confirm", "cod_order_confirm_v3", "2026-12-06T05:51:01.000Z", receipts);
const reminder = (receipts: Array<[string, string]> = [["delivered", "2026-12-06T11:51:09.000Z"]]) =>
    send("m-remind", "order_reminder_v3", "2026-12-06T11:51:03.000Z", receipts, { source: "auto_follow_up" });
const discount = (receipts: Array<[string, string]> = [["delivered", "2026-12-06T15:51:09.000Z"]]) =>
    send("m-discount", "order_discount_offer_v3", "2026-12-06T15:51:05.000Z", receipts, { source: "auto_follow_up" });

function view(rows: WaLogRow[], opts: { order?: Partial<WaOrder>; now: string; auto?: WaAutoSend | null; changes?: StatusChangeRow[] }) {
    return buildWaView({ order: order(opts.order), rows, changes: opts.changes ?? [], auto: opts.auto === undefined ? AUTO : opts.auto, now: new Date(opts.now) });
}

describe("collectOrderWhatsApp", () => {
    it("joins each send with its furthest receipt and keeps staff alerts out", () => {
        const { messages } = collectOrderWhatsApp(
            [
                ...confirmation([["sent", "2026-12-06T05:51:02.000Z"], ["delivered", "2026-12-06T05:51:04.000Z"], ["read", "2026-12-06T06:30:00.000Z"]]),
                row({ template_name: "new_order_alert_staff", recipient_type: "staff", interakt_message_id: "m-staff" }),
            ],
            order(),
        );
        expect(messages).toHaveLength(1);
        expect(messages[0]).toMatchObject({ purpose: "confirmation", state: "read", deliveredAt: "2026-12-06T05:51:04.000Z", readAt: "2026-12-06T06:30:00.000Z", sender: { kind: "bot" } });
    });

    it("names why a message failed", () => {
        const { messages } = collectOrderWhatsApp(
            [
                ...send("m-x", "cod_order_confirm_v3", "2026-12-06T05:51:01.000Z", []),
                row({ direction: "status_update", status: "failed", interakt_message_id: "m-x", reason: "Message undeliverable", created_at: "2026-12-06T05:51:09.000Z" }),
                row({ status: "failed", error: "Please correct the following error - Phone Number & Country Code provided is invalid", created_at: "2026-12-06T06:00:00.000Z" }),
            ],
            order(),
        );
        expect(messages.map((m) => [m.state, m.failure])).toEqual([["failed", "no_whatsapp"], ["failed", "bad_number"]]);
    });

    it("reads a person's send from the app and a reply the customer typed", () => {
        const { messages, replies } = collectOrderWhatsApp(
            [
                row({ source: "interakt-send", sent_by: "user-noor", interakt_message_id: "m-1" }),
                row({ direction: "inbound", status: "text", reply_text: "متى يوصل؟", created_at: "2026-12-06T06:10:00.000Z" }),
                row({ direction: "inbound", status: "received", button: "تأكيد", created_at: "2026-12-06T06:11:00.000Z" }),
            ],
            order(),
        );
        expect(messages[0].sender).toEqual({ kind: "person", userId: "user-noor", name: null });
        expect(replies.map((r) => [r.action, r.text, r.button])).toEqual([[null, "متى يوصل؟", null], ["confirmed", null, "تأكيد"]]);
    });

    it("adds a send a person made from their own phone, once", () => {
        const stamp = { last_followup_by_name: "Noor", last_followup_by_avatar: null, last_followup_at: "2026-12-06T08:00:00.000Z", last_followup_type: "reminder" as const };
        const phone = collectOrderWhatsApp(confirmation(), order(stamp)).messages;
        expect(phone.at(-1)).toMatchObject({ purpose: "reminder", via: "phone", sender: { kind: "person", name: "Noor" } });

        // The app's send route stamps the order too: that stamp is the logged send.
        const viaApp = collectOrderWhatsApp(
            [...confirmation(), row({ template_name: "order_reminder_v3", source: "interakt-send", sent_by: "user-noor", created_at: "2026-12-06T07:59:30.000Z" })],
            order(stamp),
        ).messages;
        expect(viaApp.filter((m) => m.purpose === "reminder")).toHaveLength(1);
        expect(viaApp.some((m) => m.via === "phone")).toBe(false);

        const bot = collectOrderWhatsApp(confirmation(), order({ ...stamp, last_followup_by_avatar: "bot" })).messages;
        expect(bot.some((m) => m.via === "phone")).toBe(false);
    });
});

describe("buildWaView: waiting orders, automatic sending", () => {
    it("is nothing when WhatsApp never touched the order", () => {
        expect(view([], { now: "2026-12-06T06:00:00.000Z" })).toBeNull();
    });

    it("says the confirmation arrived and when the reminder goes", () => {
        const v = view(confirmation(), { now: "2026-12-06T06:00:00.000Z" });
        expect(v?.strip).toMatchObject({
            mode: "running",
            caption: { kind: "arrived", step: "confirmation", next: { step: "reminder", at: "2026-12-06T11:51:01.000Z" } },
        });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "next", "next"]);
        expect(v.discountPercent).toBe(10);
    });

    it("holds a night order's reminder to the morning window", () => {
        const night = { created_at: "2026-12-06T22:00:00.000Z" };
        const rows = send("m-n", "cod_order_confirm_v3", "2026-12-06T22:00:02.000Z", [["delivered", "2026-12-06T22:00:05.000Z"]]);
        const v = view(rows, { order: night, now: "2026-12-06T22:10:00.000Z" });
        if (v?.strip.mode !== "running" || v.strip.caption?.kind !== "arrived" || !v.strip.caption.next) throw new Error("expected a next send");
        const at = new Date(v.strip.caption.next.at).getTime();
        // 10:00 Baghdad is 07:00Z; the per-order spread is under 30 minutes.
        expect(at).toBeGreaterThanOrEqual(Date.parse("2026-12-07T07:00:00.000Z"));
        expect(at).toBeLessThan(Date.parse("2026-12-07T07:30:00.000Z"));
    });

    it("times the discount four hours after the automatic reminder", () => {
        const v = view([...confirmation(), ...reminder()], { order: { contact_count: 2 }, now: "2026-12-06T12:00:00.000Z" });
        expect(v?.strip).toMatchObject({ caption: { kind: "arrived", step: "reminder", next: { step: "discount", at: "2026-12-06T15:51:03.000Z" } } });
    });

    it("says call them once every message is out and nothing came back", () => {
        const rows = [...confirmation(), ...reminder(), ...discount()];
        const soon = view(rows, { order: { contact_count: 3 }, now: "2026-12-06T16:00:00.000Z" });
        expect(soon?.strip).toMatchObject({ caption: { kind: "arrived", step: "discount", next: null } });
        const later = view(rows, { order: { contact_count: 3 }, now: "2026-12-06T16:30:00.000Z" });
        expect(later?.strip).toMatchObject({ caption: { kind: "call" } });
        if (later?.strip.mode !== "running") throw new Error("running");
        expect(later.strip.steps.map((s) => s.mark)).toEqual(["done", "done", "done"]);
    });

    it("says call them when the last message never arrived and nothing else is coming", () => {
        const rows = [...confirmation(), ...reminder(), ...discount([["sent", "2026-12-06T15:51:07.000Z"]])];
        const v = view(rows, { order: { contact_count: 3 }, now: "2026-12-06T17:00:00.000Z" });
        expect(v?.strip).toMatchObject({ caption: { kind: "call" } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "done", "half"]);
    });

    it("says sent but not arrived yet", () => {
        const v = view(confirmation([["sent", "2026-12-06T05:51:02.000Z"]]), { now: "2026-12-06T06:00:00.000Z" });
        expect(v?.strip).toMatchObject({ caption: { kind: "not_delivered", at: "2026-12-06T05:51:01.000Z" } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps[0].mark).toBe("half");
    });

    it("says why the confirmation failed and promises nothing after it", () => {
        const rows = [
            ...send("m-f", "cod_order_confirm_v3", "2026-12-06T05:51:01.000Z", []),
            row({ direction: "status_update", status: "failed", interakt_message_id: "m-f", reason: "Message undeliverable", created_at: "2026-12-06T05:51:05.000Z" }),
        ];
        const v = view(rows, { now: "2026-12-06T06:00:00.000Z" });
        expect(v?.strip).toMatchObject({ caption: { kind: "failed", step: "confirmation", failure: "no_whatsapp" } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["warn", "off", "off"]);
    });

    it("stops promising a send that is long overdue", () => {
        const v = view(confirmation(), { now: "2026-12-06T13:00:00.000Z" });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.upcoming).toEqual([]);
        expect(v.strip.caption).toEqual({ kind: "call" });
    });

    it("keeps reminders and discounts off when the shop switched them off", () => {
        const v = view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, reminders: false, discounts: false } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "off", "off"]);
    });

    it("promises no reminder and no discount to a customer who confirmed on their order page", () => {
        const order = { self_confirmed_at: "2026-12-06T05:55:00.000Z" };
        for (const auto of [AUTO, null]) {
            const v = view(confirmation(), { order, now: "2026-12-06T06:00:00.000Z", auto });
            if (v?.strip.mode !== "running") throw new Error("running");
            expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "off", "off"]);
            expect(v.strip.upcoming).toEqual([]);
        }
    });

    it("with the reminder off, promises the discount at the time it would have followed the reminder", () => {
        const v = view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, reminders: false } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "off", "next"]);
        expect(v.strip.upcoming).toEqual([{ step: "discount", at: "2026-12-06T15:51:01.000Z" }]);
    });

    it("promises the reminder at the shop's own hours after the confirmation", () => {
        const v = view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, reminderDelayHours: 2 } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.upcoming[0]).toEqual({ step: "reminder", at: "2026-12-06T07:51:01.000Z" });
    });

    it("after a failed confirmation sent again by hand the next day, promises the reminder the shop's hours after that send", () => {
        const rows = [
            row({ status: "failed", error: "Interakt API returned invalid response (HTTP 502)", created_at: "2026-12-06T06:01:00.000Z" }),
            ...send("m-again", "cod_order_confirm_v3", "2026-12-07T07:28:58.000Z", [["delivered", "2026-12-07T07:31:40.000Z"]], { source: "interakt-send", sent_by: "user-noor" }),
        ];
        const v = view(rows, { now: "2026-12-07T07:30:00.000Z" });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.upcoming[0]).toEqual({ step: "reminder", at: "2026-12-07T13:28:58.000Z" });
    });

    it("promises no discount after the reminder when the shop switched discounts off", () => {
        const v = view([...confirmation(), ...reminder()], {
            order: { contact_count: 2 },
            now: "2026-12-06T12:00:00.000Z",
            auto: { ...AUTO, discounts: false },
        });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "done", "off"]);
        expect(v.strip.upcoming).toEqual([]);
    });

    it("before the reminder goes, shows no discount coming when discounts are off", () => {
        const v = view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, discounts: false } });
        if (v?.strip.mode !== "running") throw new Error("running");
        expect(v.strip.steps.map((s) => s.mark)).toEqual(["done", "next", "off"]);
    });

    it("shows who sent it when a person did", () => {
        const rows = [row({ source: "interakt-send", sent_by: "user-mohammed", interakt_message_id: "m-p" }), row({ direction: "status_update", status: "delivered", interakt_message_id: "m-p", created_at: "2026-12-06T05:51:09.000Z" })];
        const v = view(rows, { now: "2026-12-06T06:00:00.000Z" });
        expect(v?.strip).toMatchObject({ caption: { kind: "by_person", step: "confirmation", sender: { kind: "person", userId: "user-mohammed" } } });
    });

    it("puts a typed reply from the customer first", () => {
        const rows = [...confirmation(), row({ direction: "inbound", status: "text", reply_text: "اريد اغير العنوان", created_at: "2026-12-06T06:05:00.000Z" })];
        expect(view(rows, { now: "2026-12-06T06:10:00.000Z" })?.strip).toMatchObject({ caption: { kind: "text", at: "2026-12-06T06:05:00.000Z" } });
    });
});

describe("buildWaView: waiting orders, sent by hand", () => {
    it("says it is time for the reminder once it is due", () => {
        const stamp = { last_followup_by_name: "Noor", last_followup_by_avatar: null, last_followup_at: "2026-12-06T05:55:00.000Z", last_followup_type: "confirmation" as const };
        const early = view([], { order: stamp, now: "2026-12-06T07:00:00.000Z", auto: null });
        expect(early?.strip).toMatchObject({ caption: { kind: "by_person", step: "confirmation", sender: { kind: "person", name: "Noor" } } });
        const due = view([], { order: stamp, now: "2026-12-06T12:00:00.000Z", auto: null });
        expect(due?.strip).toMatchObject({ caption: { kind: "due", step: "reminder" } });
        expect(due?.discountPercent).toBeNull();
    });
});

describe("buildWaView: answered orders", () => {
    const tap = (button: string, at: string) => row({ direction: "inbound", status: "received", button, created_at: at });
    const change = (to: string, by: string, at: string): StatusChangeRow => ({ order_id: ORDER_ID, from_status: "contacted", to_status: to, changed_by: by, changed_at: at });

    it("says the customer confirmed on WhatsApp, and after which message", () => {
        const quick = view([...confirmation(), tap("تأكيد", "2026-12-06T05:52:00.000Z")], {
            order: { status: "confirmed" },
            now: "2026-12-06T06:00:00.000Z",
            changes: [change("confirmed", "whatsapp_bot", "2026-12-06T05:52:01.000Z")],
        });
        expect(quick?.strip).toEqual({ mode: "done", line: { kind: "answered", action: "confirmed", by: "whatsapp", after: null, at: "2026-12-06T05:52:00.000Z" } });

        const late = view([...confirmation(), ...reminder(), ...discount(), tap("تأكيد الطلب", "2026-12-06T16:05:00.000Z")], {
            order: { status: "confirmed" },
            now: "2026-12-06T17:00:00.000Z",
        });
        expect(late?.strip).toMatchObject({ line: { kind: "answered", by: "whatsapp", after: "discount" } });
    });

    it("says the customer cancelled", () => {
        const v = view([...confirmation(), tap("إلغاء الطلب", "2026-12-06T05:53:00.000Z")], { order: { status: "cancelled" }, now: "2026-12-06T06:00:00.000Z" });
        expect(v?.strip).toMatchObject({ line: { kind: "answered", action: "cancelled", by: "whatsapp" } });
    });

    it("names the person who confirmed when the customer did not answer", () => {
        const v = view(confirmation(), { order: { status: "in_transit" }, now: "2026-12-06T09:00:00.000Z", changes: [change("confirmed", "Noor", "2026-12-06T08:20:00.000Z")] });
        expect(v?.strip).toEqual({ mode: "done", line: { kind: "answered", action: "confirmed", by: "person", name: "Noor", at: "2026-12-06T08:20:00.000Z" } });
    });

    it("shows the staff cancel that replaced the customer's confirm", () => {
        const v = view([...confirmation(), tap("تأكيد", "2026-12-06T05:52:00.000Z")], {
            order: { status: "cancelled" },
            now: "2026-12-06T09:00:00.000Z",
            changes: [
                change("confirmed", "whatsapp_bot", "2026-12-06T05:52:01.000Z"),
                { order_id: ORDER_ID, from_status: "confirmed", to_status: "cancelled", changed_by: "Karrar", changed_at: "2026-12-06T08:10:00.000Z" },
            ],
        });
        expect(v?.strip).toMatchObject({ line: { kind: "answered", action: "cancelled", by: "person", name: "Karrar" } });
    });

    it("shows a press the order did not follow as what the customer pressed, not as the answer", () => {
        const press = tap("إلغاء الطلب", "2026-12-06T09:00:00.000Z");
        const v = view([...confirmation(), tap("تأكيد", "2026-12-06T05:52:00.000Z"), press], {
            order: { status: "in_transit" },
            now: "2026-12-06T10:00:00.000Z",
            changes: [change("confirmed", "whatsapp_bot", "2026-12-06T05:52:01.000Z")],
        });
        expect(v?.strip).toMatchObject({ line: { kind: "reply", reply: { key: press.id, action: "cancelled" } } });

        const afterGivingUp = view([...confirmation(), tap("تأكيد", "2026-12-08T09:00:00.000Z")], { order: { status: "no_response" }, now: "2026-12-08T10:00:00.000Z" });
        expect(afterGivingUp?.strip).toMatchObject({ line: { kind: "reply", reply: { action: "confirmed" } } });
    });

    it("does not credit the system to a person", () => {
        const v = view(confirmation(), { order: { status: "confirmed" }, now: "2026-12-06T09:00:00.000Z", changes: [change("confirmed", "Automation", "2026-12-06T08:20:00.000Z")] });
        expect(v?.strip).toMatchObject({ line: { kind: "answered", by: "system" } });
    });

    it("shows a later delivery notice instead of the old answer", () => {
        const notice = send("m-d", "copy_of_delivery_update", "2026-12-07T13:10:00.000Z", [["delivered", "2026-12-07T13:10:05.000Z"]], { source: "prime-failed-notice" });
        const v = view([...confirmation(), tap("تأكيد", "2026-12-06T05:52:00.000Z"), ...notice], { order: { status: "in_transit" }, now: "2026-12-07T14:00:00.000Z" });
        expect(v?.strip).toMatchObject({ line: { kind: "message", message: { purpose: "deliveryUpdate", state: "delivered" } } });
    });
});

describe("stepDots", () => {
    const tap = (button: string, at: string) => row({ direction: "inbound", status: "received", button, created_at: at });
    const dots = (v: ReturnType<typeof view>) => {
        if (!v) throw new Error("expected a view");
        return stepDots(v);
    };

    it("follows a waiting order's steps: sent, then the ones still coming", () => {
        expect(dots(view(confirmation(), { now: "2026-12-06T06:00:00.000Z" }))).toEqual(["sent", "next", "next"]);
        const failed = send("m-f", "cod_order_confirm_v3", "2026-12-06T05:51:01.000Z", [["failed", "2026-12-06T05:51:09.000Z"]]);
        expect(dots(view(failed, { now: "2026-12-06T06:00:00.000Z" }))[0]).toBe("fail");
        expect(dots(view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, reminders: false, discounts: false } }))).toEqual(["sent", "off", "off"]);
        // With the reminder off the discount still comes, on its own clock.
        expect(dots(view(confirmation(), { now: "2026-12-06T06:00:00.000Z", auto: { ...AUTO, reminders: false } }))).toEqual(["sent", "off", "next"]);
    });

    it("greens the message the customer said yes after", () => {
        const quick = view([...confirmation(), tap("تأكيد", "2026-12-06T05:52:00.000Z")], { order: { status: "confirmed" }, now: "2026-12-06T06:00:00.000Z" });
        expect(dots(quick)).toEqual(["yes", "off", "off"]);
        const late = view([...confirmation(), ...reminder(), tap("تأكيد الطلب", "2026-12-06T12:05:00.000Z")], { order: { status: "confirmed" }, now: "2026-12-06T13:00:00.000Z" });
        expect(dots(late)).toEqual(["sent", "yes", "off"]);
    });

    it("marks a no in rose, and colours nothing when a person answered for them", () => {
        const no = view([...confirmation(), tap("إلغاء الطلب", "2026-12-06T05:53:00.000Z")], { order: { status: "cancelled" }, now: "2026-12-06T06:00:00.000Z" });
        expect(dots(no)).toEqual(["no", "off", "off"]);
        const byHand = view(confirmation(), {
            order: { status: "confirmed" },
            now: "2026-12-06T09:00:00.000Z",
            changes: [{ order_id: ORDER_ID, from_status: "contacted", to_status: "confirmed", changed_by: "Noor", changed_at: "2026-12-06T08:00:00.000Z" }],
        });
        expect(dots(byHand)).toEqual(["sent", "off", "off"]);
    });
});

describe("waFailureOf", () => {
    it("sorts Interakt's reasons into four", () => {
        expect(waFailureOf("Message undeliverable")).toBe("no_whatsapp");
        expect(waFailureOf("This message was not delivered to maintain healthy ecosystem engagement.")).toBe("meta_held");
        expect(waFailureOf("Please correct the following error - Phone Number & Country Code provided is invalid")).toBe("bad_number");
        expect(waFailureOf("Your wallet doesn't have sufficient balance.")).toBe("send_error");
        expect(waFailureOf(null)).toBe("send_error");
    });
});

describe("baghdadDayOffset", () => {
    it("counts days on Baghdad's calendar", () => {
        const now = new Date("2026-12-06T20:30:00.000Z"); // 23:30 Baghdad
        expect(baghdadDayOffset(new Date("2026-12-06T20:50:00.000Z"), now)).toBe(0);
        expect(baghdadDayOffset(new Date("2026-12-06T21:10:00.000Z"), now)).toBe(1); // 00:10 next day
        expect(baghdadDayOffset(new Date("2026-12-05T20:00:00.000Z"), now)).toBe(-1);
    });
});

describe("quietLineOf", () => {
    const at = "2026-12-07T00:00:00.000Z";
    const now = (min: number) => new Date(new Date(at).getTime() + min * 60_000);

    it("says the confirmation is on its way for a fresh store order on a shop that sends it", () => {
        const o = { status: "new" as const, source: "storefront" as const, created_at: at };
        expect(quietLineOf(o, AUTO, now(1))).toBe("coming");
        expect(quietLineOf(o, AUTO, now(14))).toBe("coming");
        // Late: no longer promised.
        expect(quietLineOf(o, AUTO, now(16))).toBe("unsent");
        // A shop that sends by hand.
        expect(quietLineOf(o, null, now(1))).toBe("unsent");
        // Staff typed it in: nothing goes on its own.
        expect(quietLineOf({ ...o, source: "manual" }, AUTO, now(1))).toBe("unsent");
    });

    it("names chat orders, and leaves the rest quiet", () => {
        expect(quietLineOf({ status: "confirmed", source: "whatsapp", created_at: at }, AUTO, now(1))).toBe("chat");
        expect(quietLineOf({ status: "new", source: "whatsapp", created_at: at }, AUTO, now(1))).toBe("chat");
        expect(quietLineOf({ status: "in_transit", source: "storefront", created_at: at }, AUTO, now(1))).toBe("none");
        expect(quietLineOf({ status: "confirmed", source: undefined, created_at: at }, null, now(1))).toBe("none");
    });

    it("dots: still to come while the order waits, not needed after", () => {
        expect(quietDots("coming")).toEqual(["next", "next", "next"]);
        expect(quietDots("unsent")).toEqual(["next", "next", "next"]);
        expect(quietDots("chat")).toEqual(["off", "off", "off"]);
        expect(quietDots("none")).toEqual(["off", "off", "off"]);
    });
});
