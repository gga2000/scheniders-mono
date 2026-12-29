// supabase/functions/send-order-push/index.ts
//
// Web-push sender for the computer (and any browser with push on).
//
// Invoked by the `trg_dispatch_notification` trigger on `public.notifications`
// with an `Authorization: Bearer <EDGE_PUSH_SECRET>` header. The dispatcher has
// already resolved WHO should receive this — audience, per-category push
// preference, Do Not Disturb, quiet hours, digest mode, mutes and
// self-suppression are all decided in SQL, and since 7 Dec 2026 only what
// rings is sent (public.push_rings) — so this function only has to turn one
// notification into one message (_shared/push-compose.ts), deliver it, and record what
// happened.
//
// (It kept its original name so `chat_push_config.order_function_url` and the
// deployed URL stay valid; it is no longer order-specific.)
//
// Inert until VAPID is configured ({skipped:"no_vapid"}).

import webpush from "npm:web-push@3.6.7";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";
import { deliverAll, SEND_LIMIT_MS } from "../_shared/deliver.ts";
import { compose, needsOrder, type DispatchPayload, type Locale, type OrderFacts } from "../_shared/push-compose.ts";

const EDGE_PUSH_SECRET = Deno.env.get("EDGE_PUSH_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY");
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY");
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:ops@scheniders.app";

if (VAPID_PUBLIC && VAPID_PRIVATE) {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}

const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

const OrderRowSchema = z.object({
    order_id: z.string(),
    customer_name: z.string().nullish(),
    city: z.string().nullish(),
    price: z.coerce.number().nullish(),
    delivery_fee: z.coerce.number().nullish(),
    items: z.array(z.unknown()).nullish(),
});

Deno.serve(async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ error: "method" }, 405);

    // Only the database trigger, holding the shared secret, may invoke this.
    const authHeader = req.headers.get("authorization") ?? "";
    if (!EDGE_PUSH_SECRET || authHeader !== `Bearer ${EDGE_PUSH_SECRET}`) {
        return json({ error: "unauthorized" }, 401);
    }
    if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ skipped: "no_vapid" });

    let n: DispatchPayload;
    try {
        const raw = await req.json();
        n = (raw?.record ?? raw) as DispatchPayload;
    } catch {
        return json({ error: "bad_body" }, 400);
    }

    const recipients = Array.isArray(n.recipients) ? n.recipients.filter(Boolean) : [];
    if (recipients.length === 0) return json({ sent: 0, skipped: "no_recipients" });

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE);

    const { data: subs, error: subsError } = await sb
        .from("chat_push_subscriptions")
        .select("id, user_id, endpoint, p256dh, auth")
        .in("user_id", recipients);
    // Not "nobody has pop-ups on": the console's hourly check reports the 500.
    if (subsError) {
        console.error(`send-order-push: subscriptions: ${subsError.message}`);
        return json({ error: `subscriptions: ${subsError.message}` }, 500);
    }
    if (subs.length === 0) return json({ sent: 0 });

    // Each recipient reads their own language. Compose once per locale rather
    // than once per subscription — there are only two, and a tenant usually
    // shares one.
    const { data: localeRows, error: localeError } = await sb
        .from("notification_settings")
        .select("user_id, locale")
        .in("user_id", recipients);

    // Logged, not fatal: the pop-up still goes out, in Arabic.
    if (localeError) console.error(`send-order-push: languages: ${localeError.message}`);

    const localeByUser = new Map<string, Locale>();
    for (const r of localeRows ?? []) {
        const l = (r as { user_id: string; locale: string }).locale;
        if (l === "ar" || l === "en") {
            localeByUser.set((r as { user_id: string }).user_id, l);
        }
    }

    // An order pop-up shows what the phone card shows: amount, customer, place,
    // product. A missing order still sends, worded from the row alone.
    let order: OrderFacts | null = null;
    if (needsOrder(n)) {
        const { data: row, error } = await sb
            .from("orders")
            .select("order_id, customer_name, city, price, delivery_fee, items")
            .eq("id", n.entity_id ?? "")
            .eq("tenant_id", n.tenant_id ?? "")
            .maybeSingle();
        // Logged, not fatal: the pop-up still goes out, worded from the row.
        if (error) console.error(`send-order-push: order ${n.entity_id}: ${error.message}`);
        const parsed = OrderRowSchema.safeParse(row);
        if (parsed.success) order = parsed.data;
    }

    const messageFor = new Map<Locale, string>();
    const buildMessage = (locale: Locale): string => {
        const cached = messageFor.get(locale);
        if (cached) return cached;
        const { title, body, url, actions } = compose(n, locale, order);
        const built = JSON.stringify({
            title,
            body,
            url,
            actions,
            // The service worker keeps an urgent notification on screen until it
            // is dismissed (requireInteraction), so it needs the priority.
            priority: n.priority ?? "normal",
            notificationId: n.notification_id ?? null,
            // Collapses repeated alerts about the same thing into one OS
            // notification instead of stacking them.
            tag: n.entity_id ? `${n.entity_type ?? "item"}:${n.entity_id}` : n.notification_id,
        });
        messageFor.set(locale, built);
        return built;
    };

    // Recorded so a channel that stops working is visible, rather than only
    // noticed when somebody reports silence.
    const results = await deliverAll(subs, async (s) => {
        try {
            await webpush.sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                buildMessage(localeByUser.get(s.user_id) ?? "ar"),
                { timeout: SEND_LIMIT_MS },
            );
            return { status: "sent" };
        } catch (e) {
            const err = e as { statusCode?: number; body?: unknown; message?: string };
            const code = err.statusCode;
            // 404/410 mean the browser threw the subscription away.
            const dead = code === 404 || code === 410;
            if (dead) {
                const { error } = await sb.from("chat_push_subscriptions").delete().eq("id", s.id);
                if (error) console.error(`send-order-push: dead sign-up ${s.id} not removed: ${error.message}`);
            }
            // Record WHY, not just the code. A bare "410" cannot distinguish a
            // genuinely expired subscription from a VAPID key that does not match
            // the one the browser subscribed with — the push service says so in
            // the body, and without it the next failure is another guess.
            const reason = typeof err.body === "string" && err.body.trim()
                ? err.body.trim()
                : err.message ?? "";
            return {
                status: dead ? "pruned" : "failed",
                detail: `status ${code ?? "unknown"}${reason ? ` — ${reason.slice(0, 300)}` : ""}`,
            };
        }
    });

    // Telemetry must never fail the send it is describing, but losing it is said.
    const { error: logError } = await sb.from("notification_deliveries").insert(results.map(({ device, outcome }) => ({
        notification_id: n.notification_id ?? null,
        tenant_id: n.tenant_id ?? null,
        user_id: device.user_id,
        channel: "push",
        status: outcome.status,
        detail: outcome.detail ?? null,
    })));
    if (logError) console.error(`send-order-push: deliveries not recorded: ${logError.message}`);

    const count = (status: string) => results.filter((r) => r.outcome.status === status).length;
    return json({ sent: count("sent"), pruned: count("pruned"), failed: count("failed") });
});
