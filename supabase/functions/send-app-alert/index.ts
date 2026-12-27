// supabase/functions/send-app-alert/index.ts
//
// Sends order alerts to the Fermi Android app. Invoked with `Authorization:
// Bearer <EDGE_PUSH_SECRET>` by:
//   - `trg_dispatch_app_alert` on `public.notifications` (order events, Prime
//     payments, and since 7 Dec 2026 «يحتاجك» things and team notes),
//   - `send_app_day_summaries()` at 23:00 Baghdad (the night summary),
//   - `send_app_test_ring()` when someone presses "Test ring" in Settings.
// The caller has already decided WHAT happened and WHICH phones hear about it;
// this function reads the order, writes the words in each person's language,
// and hands one data message per phone to Firebase Cloud Messaging.
//
// Data-only messages: the app's own service builds every notification, so it
// can use our sounds and channels, keep one card per order, and run the
// courier bar. A plain FCM "notification" message would be drawn by Android
// itself, with the default sound, whenever the app is in the background.
//
// Inert until FCM_SERVICE_ACCOUNT (the Firebase service account JSON) is set.
// docs/superpowers/specs/2026-12-04-android-order-alerts-design.md (round 1)
// docs/superpowers/specs/2026-12-04-phone-order-cards-design.md (1.5: cards, bar, summary)

import { createClient } from "jsr:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";
import { alertPicture } from "../_shared/alert-picture.ts";
import { deliverAll, SEND_LIMIT_MS } from "../_shared/deliver.ts";
import { compose, orderAmount, type DispatchPayload } from "../_shared/push-compose.ts";

const EDGE_PUSH_SECRET = Deno.env.get("EDGE_PUSH_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const FCM_SERVICE_ACCOUNT = Deno.env.get("FCM_SERVICE_ACCOUNT");
/** The merchant app, which also makes the small order pictures. */
const MERCHANT_APP = "https://app.usefermi.com";

/** JSON.parse that reports bad text as `null`, for zod to reject with a reason. */
function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// ── What the callers send ────────────────────────────────────────────────────

const ORDER_KINDS = [
    "new_order",
    "customer_confirmed",
    "confirmed",
    "no_answer",
    "customer_cancelled",
    "cancelled",
    "with_courier",
    "delivered",
    "rejected",
    "returning",
] as const;
type OrderKind = (typeof ORDER_KINDS)[number];

const Devices = z.array(z.string().uuid()).max(200);

/** versionCode of Fermi 1.5, the first app with order cards and the courier bar. */
const CARDS_APP_VERSION = 6;
const ROUND_ONE_KINDS: ReadonlySet<string> = new Set(["new_order", "customer_confirmed", "customer_cancelled", "test"]);
/** versionCode of Fermi 1.7, the first app that shows notes (needs_you, team_note). Older apps drop them. */
const NOTES_APP_VERSION = 8;

/**
 * One order event. `devices` hear it as drawn in the spec; `self_devices`
 * belong to the person who made the change: their card and bar follow along
 * silently, and nothing new appears for them.
 */
const OrderAlertSchema = z.object({
    notification_id: z.string().uuid(),
    tenant_id: z.string().uuid(),
    kind: z.enum(ORDER_KINDS),
    order_id: z.string().uuid(),
    devices: Devices,
    self_devices: Devices.optional(),
});

/** A Prime payment, for the one person the notification row is addressed to. */
const CourierPaidSchema = z.object({
    notification_id: z.string().uuid(),
    tenant_id: z.string().uuid(),
    kind: z.literal("courier_paid"),
    devices: Devices.min(1),
});

/** The 23:00 summary of the shop's day. */
const DaySummarySchema = z.object({
    kind: z.literal("day_summary"),
    tenant_id: z.string().uuid(),
    devices: Devices.min(1),
});

/** "Test ring" in Settings: one phone, the person's own, no order. */
const TestRingSchema = z.object({
    kind: z.literal("test"),
    tenant_id: z.string().uuid(),
    devices: z.array(z.string().uuid()).length(1),
});

/**
 * Something that is not one order's journey, worded exactly as the computer
 * pop-up words it: «يحتاجك» things ring with the cancel sound, mentions and
 * support replies arrive silently.
 */
const NoteSchema = z.object({
    notification_id: z.string().uuid(),
    tenant_id: z.string().uuid(),
    kind: z.enum(["needs_you", "team_note"]),
    devices: Devices.min(1),
});

const NotificationRowSchema = z.object({
    type: z.string(),
    category: z.string(),
    actor_name: z.string().nullish(),
    entity_type: z.string().nullish(),
    entity_id: z.string().nullish(),
    entity_label: z.string().nullish(),
    payload: z.record(z.unknown()).nullish(),
});

const BodySchema = z.union([OrderAlertSchema, CourierPaidSchema, DaySummarySchema, TestRingSchema, NoteSchema]);

const ServiceAccountSchema = z.object({
    project_id: z.string().min(1),
    client_email: z.string().email(),
    private_key: z.string().includes("PRIVATE KEY"),
});
type ServiceAccount = z.infer<typeof ServiceAccountSchema>;

// ── What we read ─────────────────────────────────────────────────────────────

const ItemSchema = z.object({
    name: z.string().nullish(),
    quantity: z.number().nullish(),
    image_url: z.string().nullish(),
});

const OrderSchema = z.object({
    order_id: z.string(),
    customer_name: z.string().nullish(),
    city: z.string().nullish(),
    phone: z.string().nullish(),
    price: z.coerce.number().nullish(),
    delivery_fee: z.coerce.number().nullish(),
    items: z.array(z.unknown()).nullish(),
});
type Order = z.infer<typeof OrderSchema>;

const HistorySchema = z.array(z.object({
    from_status: z.string().nullish(),
    to_status: z.string(),
    changed_by: z.string().nullish(),
    changed_at: z.string(),
}));
type History = z.infer<typeof HistorySchema>;

const PaymentSchema = z.object({
    amount: z.coerce.number(),
    parcels: z.coerce.number().nullish(),
    different: z.coerce.number().nullish(),
});

// ── How each event shows on the phone ────────────────────────────────────────

type Sound = "order" | "confirm" | "cancel" | "none";
type Tone = "ok" | "wait" | "stop" | "done";
type Action = "call" | "whatsapp" | "open";

/** Stages of the card's four-step track: New, Confirmed, Courier, Delivered. */
const STAGE = { new: 0, confirmed: 1, courier: 2, delivered: 3 } as const;

interface Rule {
    sound: Sound;
    /** null: the stage the order had reached before it stopped. */
    stage: number | null;
    tone: Tone;
    actions: Action[];
    /** Changes the shop's courier counts, so the bar comes along. */
    bar: boolean;
}

// Ali's table, 2026-12-04 (concept page, option C).
const RULES: Record<OrderKind, Rule> = {
    new_order: { sound: "order", stage: STAGE.new, tone: "ok", actions: ["call", "whatsapp", "open"], bar: false },
    customer_confirmed: { sound: "confirm", stage: STAGE.confirmed, tone: "ok", actions: ["open"], bar: false },
    confirmed: { sound: "none", stage: STAGE.confirmed, tone: "ok", actions: ["open"], bar: false },
    no_answer: { sound: "none", stage: STAGE.new, tone: "wait", actions: ["call", "whatsapp"], bar: false },
    customer_cancelled: { sound: "cancel", stage: STAGE.new, tone: "stop", actions: ["call", "open"], bar: false },
    cancelled: { sound: "none", stage: null, tone: "stop", actions: ["call", "open"], bar: false },
    with_courier: { sound: "none", stage: STAGE.courier, tone: "ok", actions: ["open"], bar: true },
    delivered: { sound: "none", stage: STAGE.delivered, tone: "done", actions: ["open"], bar: true },
    rejected: { sound: "cancel", stage: STAGE.courier, tone: "stop", actions: ["call", "open"], bar: true },
    returning: { sound: "cancel", stage: STAGE.courier, tone: "stop", actions: ["call", "open"], bar: true },
};

/** How far an order had got, from the status it left. */
function stageBefore(status: string | null | undefined): number {
    switch (status) {
        case "confirmed": return STAGE.confirmed;
        case "in_transit":
        case "rejected":
        case "return_pending": return STAGE.courier;
        case "delivered":
        case "completed": return STAGE.delivered;
        default: return STAGE.new;
    }
}

type Locale = "ar" | "en";

/** Whole dinars, grouped with commas as the app shows them. */
const iqd = (n: number, locale: Locale) =>
    `${Math.round(n).toLocaleString("en-US")} ${locale === "ar" ? "د.ع" : "IQD"}`;

const BAGHDAD = "Asia/Baghdad";

/** "8:05 م" / "8:05 PM", Baghdad time. */
function clock(iso: string, locale: Locale): string {
    const text = new Intl.DateTimeFormat("en-US", {
        timeZone: BAGHDAD, hour: "numeric", minute: "2-digit", hour12: true,
    }).format(new Date(iso));
    return locale === "ar" ? text.replace("AM", "ص").replace("PM", "م") : text;
}

/** Start of today in Baghdad (UTC+3 all year, no daylight saving). */
function baghdadDay(now: Date): { start: Date; day: string; hour: number } {
    const shifted = new Date(now.getTime() + 3 * 3600 * 1000);
    const day = shifted.toISOString().slice(0, 10);
    return { start: new Date(`${day}T00:00:00+03:00`), day, hour: shifted.getUTCHours() };
}

/**
 * The customer's number as international digits for tel: and wa.me, or "".
 * Iraqi numbers are stored as 07XXXXXXXXX; a few arrive as +964… or 00964….
 */
function intlPhone(raw: string | null | undefined): string {
    const digits = (raw ?? "").replace(/\D/g, "");
    if (/^9647\d{9}$/.test(digits)) return digits;
    if (/^009647\d{9}$/.test(digits)) return digits.slice(2);
    if (/^07\d{9}$/.test(digits)) return `964${digits.slice(1)}`;
    if (/^7\d{9}$/.test(digits)) return `964${digits}`;
    return "";
}

const COPY = {
    ar: {
        customer: "الزبون",
        more: (n: number) => `و${n} غيره`,
        newOrder: (amount: string) => `طلب جديد · ${amount}`,
        newOrderNoAmount: "طلب جديد",
        title: {
            customer_confirmed: (who: string) => `${who} أكّد على الواتساب`,
            confirmed: (who: string) => `تأكّد طلب ${who}`,
            no_answer: (who: string) => `${who} ما رد`,
            customer_cancelled: (who: string) => `${who} لغى على الواتساب`,
            cancelled: (who: string) => `انلغى طلب ${who}`,
            with_courier: (who: string) => `طلب ${who} صار عند المندوب`,
            delivered: (who: string) => `وصل طلب ${who}`,
            rejected: (who: string) => `${who} رفض الطلب عند الباب`,
            returning: (who: string) => `طلب ${who} راجع للمحل`,
        },
        // Locked screen: the order number, never the customer's name.
        locked: {
            customer_confirmed: "الزبون أكّد",
            confirmed: "تأكّد",
            no_answer: "الزبون ما رد",
            customer_cancelled: "الزبون لغى",
            cancelled: "انلغى",
            with_courier: "عند المندوب",
            delivered: "وصل",
            rejected: "انرفض عند الباب",
            returning: "راجع للمحل",
        },
        lockedTitle: (ref: string, word: string) => `الطلب ${ref} · ${word}`,
        log: {
            new: "طلب جديد",
            pending_checkout: "طلب جديد",
            contacted: "اندزت رسالة التأكيد",
            confirmed: "تأكّد",
            confirmedWhatsapp: "أكّد على الواتساب",
            no_response: "ما رد",
            cancelled: "انلغى",
            cancelledWhatsapp: "لغى على الواتساب",
            in_transit: "صار عند المندوب",
            delivered: "وصل للزبون",
            rejected: "رفضه عند الباب",
            return_pending: "راجع للمحل",
            completed: "خلص",
        } as Record<string, string>,
        barTitle: (withCourier: number, delivered: number) => `عند المندوب ${withCourier} · وصلت اليوم ${delivered}`,
        barBack: (n: number) => `رجعت اليوم ${n}`,
        barNoneBack: "ماكو راجع اليوم",
        barChip: (delivered: number) => `وصلت ${delivered}`,
        summaryTitle: (created: number, delivered: number) => `خلاصة اليوم: جديدة ${created} · وصلت ${delivered}`,
        summaryCounts: (withCourier: number, back: number, cancelled: number) =>
            `عند المندوب ${withCourier} · رجعت ${back} · انلغت ${cancelled}`,
        summaryValue: (amount: string) => `قيمة اللي وصل اليوم ${amount}`,
        paidTitle: (amount: string) => `وصلتك دفعة من Prime · ${amount}`,
        paidLocked: "وصلتك دفعة من Prime",
        paidBody: (parcels: number) => `${parcels} طرد`,
        paidDifferent: (n: number) => `${n} بيها فرق`,
        testTitle: "طلب تجريبي · 25,000 د.ع",
        testBody: "هاي الرنة وصلت من Fermi. هيج راح يرن كل طلب جديد.",
    },
    en: {
        customer: "Customer",
        more: (n: number) => `+${n} more`,
        newOrder: (amount: string) => `New order · ${amount}`,
        newOrderNoAmount: "New order",
        title: {
            customer_confirmed: (who: string) => `${who} confirmed on WhatsApp`,
            confirmed: (who: string) => `${who}'s order confirmed`,
            no_answer: (who: string) => `${who} didn't answer`,
            customer_cancelled: (who: string) => `${who} cancelled on WhatsApp`,
            cancelled: (who: string) => `${who}'s order cancelled`,
            with_courier: (who: string) => `${who}'s order is with the courier`,
            delivered: (who: string) => `Delivered to ${who}`,
            rejected: (who: string) => `${who} rejected it at the door`,
            returning: (who: string) => `${who}'s order is coming back`,
        },
        locked: {
            customer_confirmed: "customer confirmed",
            confirmed: "confirmed",
            no_answer: "no answer",
            customer_cancelled: "customer cancelled",
            cancelled: "cancelled",
            with_courier: "with the courier",
            delivered: "delivered",
            rejected: "rejected at the door",
            returning: "coming back",
        },
        lockedTitle: (ref: string, word: string) => `Order ${ref} · ${word}`,
        log: {
            new: "New order",
            pending_checkout: "New order",
            contacted: "Confirmation message sent",
            confirmed: "Confirmed",
            confirmedWhatsapp: "Confirmed on WhatsApp",
            no_response: "No answer",
            cancelled: "Cancelled",
            cancelledWhatsapp: "Cancelled on WhatsApp",
            in_transit: "With the courier",
            delivered: "Delivered",
            rejected: "Rejected at the door",
            return_pending: "Coming back",
            completed: "Completed",
        } as Record<string, string>,
        barTitle: (withCourier: number, delivered: number) => `With courier ${withCourier} · Delivered today ${delivered}`,
        barBack: (n: number) => `${n} back today`,
        barNoneBack: "Nothing back today",
        barChip: (delivered: number) => `${delivered} done`,
        summaryTitle: (created: number, delivered: number) => `Today: ${created} new · ${delivered} delivered`,
        summaryCounts: (withCourier: number, back: number, cancelled: number) =>
            `With courier ${withCourier} · Back ${back} · Cancelled ${cancelled}`,
        summaryValue: (amount: string) => `Delivered today ${amount}`,
        paidTitle: (amount: string) => `Prime paid you ${amount}`,
        paidLocked: "Prime sent a payment",
        paidBody: (parcels: number) => `${parcels} parcels`,
        paidDifferent: (n: number) => `${n} with a difference`,
        testTitle: "Test order · 25,000 IQD",
        testBody: "This ring came from Fermi. Every new order will ring like this.",
    },
} as const;

/** Every field the phone reads. All strings: FCM data values must be. */
interface Message {
    title: string;
    body: string;
    /** Shown on a locked screen instead of the full text: no customer name. */
    public_title: string;
    image: string;
    sound: Sound;
    update_only: "0" | "1";
    stage: string;
    tone: Tone | "";
    phone: string;
    actions: string;
    open_path: string;
}

const blankMessage = (title: string, body: string, publicTitle: string, openPath: string): Message => ({
    title,
    body,
    public_title: publicTitle,
    image: "",
    sound: "none",
    update_only: "0",
    stage: "",
    tone: "",
    phone: "",
    actions: "",
    open_path: openPath,
});

function composeTest(locale: Locale): Message {
    const t = COPY[locale];
    return { ...blankMessage(t.testTitle, t.testBody, t.testTitle, "/orders"), sound: "order" };
}

function logLine(row: History[number], locale: Locale): string {
    const words = COPY[locale].log;
    const byBot = row.changed_by === "whatsapp_bot";
    const word = row.to_status === "confirmed" && byBot
        ? words.confirmedWhatsapp
        : row.to_status === "cancelled" && byBot
            ? words.cancelledWhatsapp
            : words[row.to_status];
    return word ? `${clock(row.changed_at, locale)}  ${word}` : "";
}

function composeOrder(
    kind: OrderKind, orderUuid: string, order: Order, history: History, locale: Locale, quiet: boolean,
): Message {
    const t = COPY[locale];
    const rule = RULES[kind];
    const ref = `#${order.order_id}`;
    const who = order.customer_name?.trim() || t.customer;
    const place = order.city?.trim() ?? "";
    const amount = orderAmount(order, locale);
    const items = (order.items ?? [])
        .map((raw) => ItemSchema.safeParse(raw))
        .flatMap((r) => (r.success ? [r.data] : []));
    const first = items[0];
    const firstLine = first?.name
        ? `${first.name}${first.quantity && first.quantity > 1 ? ` ×${first.quantity}` : ""}`
        : "";
    const productLine = items.length > 1 && firstLine ? `${firstLine} ${t.more(items.length - 1)}` : firstLine;
    const photo = items.find((i) => typeof i.image_url === "string" && i.image_url.startsWith("https://"))?.image_url ?? "";
    const phone = intlPhone(order.phone);
    const actions = rule.actions.filter((a) => a === "open" || phone !== "");
    const stage = rule.stage ?? stageBefore(history[0]?.from_status);

    const shared = {
        image: alertPicture(photo, MERCHANT_APP),
        sound: quiet ? "none" as const : rule.sound,
        // A silent change never brings back a card the person already dealt with.
        update_only: quiet || rule.sound === "none" ? "1" as const : "0" as const,
        stage: String(stage),
        tone: rule.tone,
        phone,
        actions: actions.join(","),
        open_path: `/orders?order=${encodeURIComponent(orderUuid)}`,
    };

    if (kind === "new_order") {
        const title = amount ? t.newOrder(amount) : t.newOrderNoAmount;
        return {
            ...shared,
            title,
            body: [[who, place].filter(Boolean).join(" · "), productLine].filter(Boolean).join("\n"),
            public_title: title,
        };
    }
    const log = history.map((row) => logLine(row, locale)).filter(Boolean);
    return {
        ...shared,
        title: t.title[kind](who),
        body: [[amount, place, productLine].filter(Boolean).join(" · "), ...log].filter(Boolean).join("\n"),
        public_title: t.lockedTitle(ref, t.locked[kind]),
    };
}

interface Counts {
    withCourier: number;
    delivered: number;
    back: number;
}

interface Bar {
    bar_title: string;
    bar_text: string;
    bar_chip: string;
    bar_day: string;
    bar_at: string;
    bar_until: string;
}

function composeBar(counts: Counts, locale: Locale, day: string, at: number, until: number): Bar {
    const t = COPY[locale];
    return {
        bar_title: t.barTitle(counts.withCourier, counts.delivered),
        bar_text: counts.back > 0 ? t.barBack(counts.back) : t.barNoneBack,
        bar_chip: t.barChip(counts.delivered),
        bar_day: day,
        bar_at: String(at),
        bar_until: String(until),
    };
}

// ── Google OAuth for FCM HTTP v1 ─────────────────────────────────────────────

const b64url = (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlText = (text: string) => b64url(new TextEncoder().encode(text));

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(sa: ServiceAccount): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (cachedToken && cachedToken.expiresAt - 60 > now) return cachedToken.value;

    const header = b64urlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = b64urlText(JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
    }));
    const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
        "pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
    );
    const signature = new Uint8Array(
        await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`)),
    );
    const assertion = `${header}.${claims}.${b64url(signature)}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
        signal: AbortSignal.timeout(SEND_LIMIT_MS),
    });
    const parsed = z.object({ access_token: z.string(), expires_in: z.number() }).safeParse(await res.json());
    if (!res.ok || !parsed.success) throw new Error(`google token ${res.status}`);
    cachedToken = { value: parsed.data.access_token, expiresAt: now + parsed.data.expires_in };
    return cachedToken.value;
}

/** FCM says the token will never work again: the app was uninstalled or reset. */
const isDeadToken = (status: number, body: string) =>
    status === 404 || (status === 400 && body.includes("registration token")) || body.includes("UNREGISTERED");

Deno.serve(async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!EDGE_PUSH_SECRET || req.headers.get("authorization") !== `Bearer ${EDGE_PUSH_SECRET}`) {
        return json({ error: "unauthorized" }, 401);
    }
    if (!FCM_SERVICE_ACCOUNT) return json({ skipped: "no_fcm" });

    const sa = ServiceAccountSchema.safeParse(parseJson(FCM_SERVICE_ACCOUNT));
    if (!sa.success) return json({ error: "bad_service_account" }, 500);

    const body = BodySchema.safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "bad_body" }, 400);
    const n = body.data;

    const selfDevices = new Set("self_devices" in n ? n.self_devices ?? [] : []);
    const isNote = n.kind === "needs_you" || n.kind === "team_note";
    const wanted = [...new Set([...n.devices, ...selfDevices])];
    if (wanted.length === 0) return json({ sent: 0 });

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE);
    const now = new Date();
    const today = baghdadDay(now);

    /**
     * What the courier has and did today. The bar and the 23:00 summary both
     * read it here, so they can never say two different numbers.
     */
    const courierDay = async () => {
        const start = today.start.toISOString();
        const [withCourier, delivered, back] = await Promise.all([
            sb.from("orders").select("id", { count: "exact", head: true })
                .eq("tenant_id", n.tenant_id).is("deleted_at", null).eq("status", "in_transit").not("is_test", "is", true),
            // Sales only: a refund that closed today, or a sale since sent back, is not a delivery.
            sb.from("orders").select("price")
                .eq("tenant_id", n.tenant_id).is("deleted_at", null).gte("delivered_at", start)
                .in("status", ["delivered", "completed"]).not("is_return", "is", true)
                .not("is_test", "is", true).is("take_kind", null),
            sb.from("order_status_history").select("order_id")
                .eq("tenant_id", n.tenant_id).in("to_status", ["rejected", "return_pending"]).gte("changed_at", start),
        ]);
        const deliveredRows = delivered.data ?? [];
        return {
            error: withCourier.error ?? delivered.error ?? back.error,
            counts: {
                withCourier: withCourier.count ?? 0,
                delivered: deliveredRows.length,
                back: new Set((back.data ?? []).map((r) => r.order_id)).size,
            } satisfies Counts,
            deliveredValue: deliveredRows.reduce((sum, r) => sum + (Number(r.price) || 0), 0),
        };
    };

    const { data: deviceRows, error: devError } = await sb
        .from("app_devices")
        .select("id, user_id, fcm_token, app_version")
        .in("id", wanted)
        .eq("tenant_id", n.tenant_id)
        .not("fcm_token", "is", null);
    if (devError) return json({ error: `devices: ${devError.message}` }, 500);
    // Phones older than 1.5 know only the round-1 kinds and would ring for a
    // person's own change, so they get only what they got before.
    // Notes need 1.7.
    const devices = (deviceRows ?? []).filter((d) => isNote
        ? (d.app_version ?? 0) >= NOTES_APP_VERSION
        : (d.app_version ?? 0) >= CARDS_APP_VERSION || (ROUND_ONE_KINDS.has(n.kind) && !selfDevices.has(d.id)));
    if (devices.length === 0) return json({ sent: 0 });

    const userIds = [...new Set(devices.map((d) => d.user_id))];
    const [{ data: localeRows }, { data: roleRows }] = await Promise.all([
        sb.from("notification_settings").select("user_id, locale").eq("tenant_id", n.tenant_id).in("user_id", userIds),
        sb.from("tenant_members").select("user_id, role").eq("tenant_id", n.tenant_id).in("user_id", userIds),
    ]);
    const localeOf = new Map<string, Locale>();
    for (const row of localeRows ?? []) {
        if (row.locale === "en" || row.locale === "ar") localeOf.set(row.user_id, row.locale);
    }
    const adminIds = new Set((roleRows ?? []).filter((r) => r.role === "admin").map((r) => r.user_id));

    /** One message per phone, by the phone's owner's language and role. */
    let messageFor: (userId: string, deviceId: string) => Record<string, string>;
    /** Silent kinds go at normal priority: FCM demotes apps whose high-priority messages show nothing. */
    let loud = false;
    let ttl = "900s";
    let notificationId: string | null = null;
    let orderId = "";
    let orderNumber = "";

    if (n.kind === "test") {
        loud = true;
        messageFor = (userId) => ({ ...composeTest(localeOf.get(userId) ?? "ar") });
    } else if (n.kind === "courier_paid") {
        notificationId = n.notification_id;
        const { data: row, error } = await sb
            .from("notifications")
            .select("payload")
            .eq("id", n.notification_id)
            .eq("tenant_id", n.tenant_id)
            .maybeSingle();
        if (error) return json({ error: `payment: ${error.message}` }, 500);
        const payment = PaymentSchema.safeParse(row?.payload);
        if (!payment.success) return json({ skipped: "no_payment" });
        const p = payment.data;
        ttl = "3600s";
        messageFor = (userId) => {
            const locale = localeOf.get(userId) ?? "ar";
            const t = COPY[locale];
            const body = [
                p.parcels ? t.paidBody(p.parcels) : "",
                p.different ? t.paidDifferent(p.different) : "",
            ].filter(Boolean).join(" · ");
            return { ...blankMessage(t.paidTitle(iqd(p.amount, locale)), body, t.paidLocked, "/prime") };
        };
    } else if (n.kind === "needs_you" || n.kind === "team_note") {
        notificationId = n.notification_id;
        const { data: row, error } = await sb
            .from("notifications")
            .select("type, category, actor_name, entity_type, entity_id, entity_label, payload")
            .eq("id", n.notification_id)
            .eq("tenant_id", n.tenant_id)
            .maybeSingle();
        if (error) return json({ error: `note: ${error.message}` }, 500);
        const note = NotificationRowSchema.safeParse(row);
        if (!note.success) return json({ skipped: "no_notification" });
        const payload: DispatchPayload = { ...note.data, tenant_id: n.tenant_id };
        const sound = n.kind === "needs_you" ? "cancel" as const : "none" as const;
        loud = sound !== "none";
        ttl = "3600s";
        messageFor = (userId) => {
            const words = compose(payload, localeOf.get(userId) ?? "ar");
            return { ...blankMessage(words.title, words.body, words.title, words.url), sound };
        };
    } else if (n.kind === "day_summary") {
        const start = today.start.toISOString();
        const [created, courier, cancelledRows] = await Promise.all([
            sb.from("orders").select("id", { count: "exact", head: true })
                .eq("tenant_id", n.tenant_id).is("deleted_at", null).neq("status", "pending_checkout").gte("created_at", start)
                // Orders from customers: no test order, no stock taken by hand, no refund.
                .not("is_test", "is", true).is("take_kind", null).not("is_return", "is", true),
            courierDay(),
            sb.from("order_status_history").select("order_id")
                .eq("tenant_id", n.tenant_id).eq("to_status", "cancelled").gte("changed_at", start),
        ]);
        const failed = created.error ?? courier.error ?? cancelledRows.error;
        if (failed) return json({ error: `summary: ${failed.message}` }, 500);
        const { withCourier, delivered, back } = courier.counts;
        const value = courier.deliveredValue;
        const cancelled = new Set((cancelledRows.data ?? []).map((r) => r.order_id)).size;
        ttl = "3600s";
        messageFor = (userId) => {
            const locale = localeOf.get(userId) ?? "ar";
            const t = COPY[locale];
            const title = t.summaryTitle(created.count ?? 0, delivered);
            const lines = [t.summaryCounts(withCourier, back, cancelled)];
            // Money is for the shop's admins; employees see counts.
            if (adminIds.has(userId) && value > 0) lines.push(t.summaryValue(iqd(value, locale)));
            return { ...blankMessage(title, lines.join("\n"), title, "/orders") };
        };
    } else {
        notificationId = n.notification_id;
        orderId = n.order_id;
        const [{ data: orderRow, error: orderError }, { data: historyRows, error: historyError }] = await Promise.all([
            sb.from("orders")
                .select("order_id, customer_name, city, phone, price, delivery_fee, items")
                .eq("id", n.order_id)
                .eq("tenant_id", n.tenant_id)
                .maybeSingle(),
            sb.from("order_status_history")
                .select("from_status, to_status, changed_by, changed_at")
                .eq("order_id", n.order_id)
                .eq("tenant_id", n.tenant_id)
                .order("changed_at", { ascending: false })
                .limit(3),
        ]);
        if (orderError) return json({ error: `order: ${orderError.message}` }, 500);
        if (historyError) return json({ error: `history: ${historyError.message}` }, 500);
        const parsed = OrderSchema.safeParse(orderRow);
        if (!parsed.success) return json({ skipped: "no_order" });
        const order = parsed.data;
        const history = HistorySchema.safeParse(historyRows ?? []);
        const log = history.success ? history.data : [];
        orderNumber = order.order_id;

        const rule = RULES[n.kind];
        loud = rule.sound !== "none" && n.devices.length > 0;
        // A new order an hour late is still worth hearing about; anything else that late is not.
        ttl = n.kind === "new_order" ? "3600s" : "900s";

        // The bar runs from 06:00 to 23:00 Baghdad, when parcels move.
        let counts: Counts | null = null;
        if (rule.bar && today.hour >= 6 && today.hour < 23) {
            const courier = await courierDay();
            if (!courier.error) counts = courier.counts;
        }
        const until = today.start.getTime() + 23 * 3600 * 1000;
        const kind = n.kind;
        messageFor = (userId, deviceId) => {
            const locale = localeOf.get(userId) ?? "ar";
            const message = composeOrder(kind, n.order_id, order, log, locale, selfDevices.has(deviceId));
            return {
                ...message,
                ...(counts ? composeBar(counts, locale, today.day, now.getTime(), until) : {}),
            };
        };
    }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.data.project_id}/messages:send`;
    // One sign-in with Google for all phones. If it fails, each phone gets its failed row.
    const signedIn = accessToken(sa.data);

    const results = await deliverAll(devices, async (d) => {
        const token = await signedIn;
        const quiet = selfDevices.has(d.id);
        const res = await fetch(endpoint, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                message: {
                    token: d.fcm_token,
                    android: { priority: loud && !quiet ? "HIGH" : "NORMAL", ttl },
                    data: {
                        ...messageFor(d.user_id, d.id),
                        kind: n.kind,
                        notification_id: notificationId ?? "",
                        order_id: orderId,
                        order_number: orderNumber,
                    },
                },
            }),
            signal: AbortSignal.timeout(SEND_LIMIT_MS),
        });
        if (res.ok) return { status: "sent", detail: `${n.kind}${quiet ? " (own change)" : ""}` };
        const text = await res.text();
        const dead = isDeadToken(res.status, text);
        if (dead) {
            const { error } = await sb.from("app_devices").update({ fcm_token: null }).eq("id", d.id);
            if (error) console.error(`send-app-alert: dead phone ${d.id} not cleared: ${error.message}`);
        }
        return { status: dead ? "pruned" : "failed", detail: `${n.kind} status ${res.status} — ${text.slice(0, 300)}` };
    });

    const { error: logError } = await sb.from("notification_deliveries").insert(results.map(({ device, outcome }) => ({
        notification_id: notificationId,
        tenant_id: n.tenant_id,
        user_id: device.user_id,
        channel: "app",
        status: outcome.status,
        detail: outcome.detail ?? null,
    })));
    if (logError) console.error(`send-app-alert: deliveries not recorded: ${logError.message}`);
    const sent = results.filter((r) => r.outcome.status === "sent").length;
    return json({ sent, of: devices.length, ...(logError ? { log_error: logError.message } : {}) });
});
