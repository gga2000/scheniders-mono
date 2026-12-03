// supabase/functions/send-app-alert/index.ts
//
// Rings the Fermi Android app. Invoked with `Authorization: Bearer
// <EDGE_PUSH_SECRET>` by `trg_dispatch_app_alert` on `public.notifications`,
// and by `send_app_test_ring()` when someone presses "Test ring" in Settings.
// The caller has already decided WHAT rings (new_order, customer_confirmed,
// customer_cancelled, test) and WHICH phones; this function reads the order,
// writes the words, and hands one data message per phone to Firebase Cloud
// Messaging.
//
// Data-only messages at HIGH priority: the app's own service builds the
// notification, so it can use our sounds, our channels and ring until opened.
// A plain FCM "notification" message would be drawn by Android itself, with the
// default sound, whenever the app is in the background.
//
// Inert until FCM_SERVICE_ACCOUNT (the Firebase service account JSON) is set.
// docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

import { createClient } from "jsr:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";

const EDGE_PUSH_SECRET = Deno.env.get("EDGE_PUSH_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const FCM_SERVICE_ACCOUNT = Deno.env.get("FCM_SERVICE_ACCOUNT");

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

const OrderAlertSchema = z.object({
    notification_id: z.string().uuid(),
    tenant_id: z.string().uuid(),
    kind: z.enum(["new_order", "customer_confirmed", "customer_cancelled"]),
    order_id: z.string().uuid(),
    devices: z.array(z.string().uuid()).min(1).max(200),
});
type OrderAlert = z.infer<typeof OrderAlertSchema>;

/** "Test ring" in Settings: one phone, the person's own, no order. */
const TestRingSchema = z.object({
    kind: z.literal("test"),
    tenant_id: z.string().uuid(),
    devices: z.array(z.string().uuid()).length(1),
});

const BodySchema = z.union([OrderAlertSchema, TestRingSchema]);

const ServiceAccountSchema = z.object({
    project_id: z.string().min(1),
    client_email: z.string().email(),
    private_key: z.string().includes("PRIVATE KEY"),
});
type ServiceAccount = z.infer<typeof ServiceAccountSchema>;

const ItemSchema = z.object({
    name: z.string().nullish(),
    quantity: z.number().nullish(),
    image_url: z.string().nullish(),
});

const OrderSchema = z.object({
    order_id: z.string(),
    customer_name: z.string().nullish(),
    city: z.string().nullish(),
    price: z.coerce.number().nullish(),
    items: z.array(z.unknown()).nullish(),
});

type Locale = "ar" | "en";

/** Whole dinars, grouped with commas as the app shows them. */
const iqd = (n: number, locale: Locale) =>
    `${Math.round(n).toLocaleString("en-US")} ${locale === "ar" ? "د.ع" : "IQD"}`;

const COPY = {
    ar: {
        newOrder: (amount: string) => `طلب جديد · ${amount}`,
        newOrderNoAmount: "طلب جديد",
        confirmed: (ref: string) => `الزبون أكّد الطلب ${ref} على الواتساب`,
        cancelled: (ref: string) => `انلغى الطلب ${ref} من الواتساب`,
        more: (n: number) => `و${n} غيره`,
        customer: "زبون",
        testTitle: "طلب تجريبي · 25,000 د.ع",
        testBody: "هاي الرنة وصلت من Fermi. هيج راح يرن كل طلب جديد.",
    },
    en: {
        newOrder: (amount: string) => `New order · ${amount}`,
        newOrderNoAmount: "New order",
        confirmed: (ref: string) => `Customer confirmed ${ref} on WhatsApp`,
        cancelled: (ref: string) => `${ref} was cancelled on WhatsApp`,
        more: (n: number) => `+${n} more`,
        customer: "Customer",
        testTitle: "Test order · 25,000 IQD",
        testBody: "This ring came from Fermi. Every new order will ring like this.",
    },
} as const;

interface Message {
    title: string;
    body: string;
    /** Shown on a locked screen instead of the full text: no customer name. */
    publicTitle: string;
    image: string;
}

function composeTest(locale: Locale): Message {
    const t = COPY[locale];
    return { title: t.testTitle, body: t.testBody, publicTitle: t.testTitle, image: "" };
}

function compose(kind: OrderAlert["kind"], order: z.infer<typeof OrderSchema>, locale: Locale): Message {
    const t = COPY[locale];
    const ref = `#${order.order_id}`;
    const who = order.customer_name?.trim() || t.customer;
    const place = order.city?.trim() ?? "";
    const amount = typeof order.price === "number" && order.price > 0 ? iqd(order.price, locale) : "";
    const items = (order.items ?? [])
        .map((raw) => ItemSchema.safeParse(raw))
        .flatMap((r) => (r.success ? [r.data] : []));
    const first = items[0];
    const firstLine = first?.name
        ? `${first.name}${first.quantity && first.quantity > 1 ? ` ×${first.quantity}` : ""}`
        : "";
    const productLine = items.length > 1 && firstLine ? `${firstLine} ${t.more(items.length - 1)}` : firstLine;
    const image = items.find((i) => typeof i.image_url === "string" && i.image_url.startsWith("https://"))?.image_url ?? "";

    if (kind === "new_order") {
        const title = amount ? t.newOrder(amount) : t.newOrderNoAmount;
        return {
            title,
            body: [[who, place].filter(Boolean).join(" · "), productLine].filter(Boolean).join("\n"),
            publicTitle: title,
            image,
        };
    }
    const title = kind === "customer_confirmed" ? t.confirmed(ref) : t.cancelled(ref);
    return {
        title,
        body: [who, amount].filter(Boolean).join(" · "),
        publicTitle: title,
        image: "",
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

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE);

    const { data: devices, error: devError } = await sb
        .from("app_devices")
        .select("id, user_id, fcm_token")
        .in("id", n.devices)
        .eq("tenant_id", n.tenant_id)
        .not("fcm_token", "is", null);
    if (devError) return json({ error: `devices: ${devError.message}` }, 500);

    // A test ring has no order to read.
    let order: z.infer<typeof OrderSchema> | null = null;
    if (n.kind !== "test") {
        const { data: orderRow, error: orderError } = await sb
            .from("orders")
            .select("order_id, customer_name, city, price, items")
            .eq("id", n.order_id)
            .eq("tenant_id", n.tenant_id)
            .maybeSingle();
        if (orderError) return json({ error: `order: ${orderError.message}` }, 500);
        const parsed = OrderSchema.safeParse(orderRow);
        if (!parsed.success) return json({ skipped: "no_order" });
        order = parsed.data;
    }
    if (!devices || devices.length === 0) return json({ sent: 0 });

    const { data: localeRows } = await sb
        .from("notification_settings")
        .select("user_id, locale")
        .eq("tenant_id", n.tenant_id)
        .in("user_id", devices.map((d) => d.user_id));
    const localeOf = new Map<string, Locale>();
    for (const row of localeRows ?? []) {
        if (row.locale === "en" || row.locale === "ar") localeOf.set(row.user_id, row.locale);
    }

    const token = await accessToken(sa.data);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.data.project_id}/messages:send`;
    // A new order an hour late is still worth hearing about; a WhatsApp
    // confirmation (or a test) that late is not.
    const ttl = n.kind === "new_order" ? "3600s" : "900s";
    const notificationId = n.kind === "test" ? null : n.notification_id;

    const deliveries: Record<string, unknown>[] = [];
    let sent = 0;

    await Promise.all(devices.map(async (d) => {
        const locale = localeOf.get(d.user_id) ?? "ar";
        const msg = n.kind === "test" || !order ? composeTest(locale) : compose(n.kind, order, locale);
        const res = await fetch(endpoint, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                message: {
                    token: d.fcm_token,
                    android: { priority: "HIGH", ttl },
                    data: {
                        kind: n.kind,
                        notification_id: notificationId ?? "",
                        order_id: n.kind === "test" ? "" : n.order_id,
                        order_number: order?.order_id ?? "",
                        title: msg.title,
                        body: msg.body,
                        public_title: msg.publicTitle,
                        image: msg.image,
                    },
                },
            }),
        });
        const text = res.ok ? "" : await res.text();
        if (res.ok) {
            sent++;
        } else if (isDeadToken(res.status, text)) {
            await sb.from("app_devices").update({ fcm_token: null }).eq("id", d.id);
        }
        deliveries.push({
            notification_id: notificationId,
            tenant_id: n.tenant_id,
            user_id: d.user_id,
            channel: "app",
            status: res.ok ? "sent" : isDeadToken(res.status, text) ? "pruned" : "failed",
            detail: res.ok ? n.kind : `${n.kind} status ${res.status} — ${text.slice(0, 300)}`,
        });
    }));

    const { error: logError } = await sb.from("notification_deliveries").insert(deliveries);
    return json({ sent, of: devices.length, ...(logError ? { log_error: logError.message } : {}) });
});
