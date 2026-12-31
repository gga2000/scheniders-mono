// supabase/functions/send-staff-push/index.ts
//
// Web-push sender for the staff console. Nine messages (worded in payload.ts):
//   - a new shop signed up (kind "signup"): from `public.staff_signup_alert()`,
//     a trigger on the owner's first membership, to super admins;
//   - "a merchant wrote to support": from the `trg_support_notify_staff`
//     trigger on `public.support_messages` (merchant messages only), to the
//     shop's support person first; from `public.support_ring_team()` to the
//     rest when nobody answered in 2 minutes;
//   - "a merchant has waited past 5 minutes" (kind "late"): from
//     `public.support_alert_late()`, run every minute by pg_cron, to the
//     supervisor;
//   - the week in numbers (kind "weekly"): from
//     `public.support_weekly_report()`, Sundays 10 AM Baghdad, to super admins;
//   - a transfer receipt to check on Payments (kind "receipt", money desk q6):
//     from `trg_topup_notify_staff` on `public.wallet_topup_requests`, and from
//     `public.topup_alert_waiting()` every 5 minutes for receipts no phone
//     heard about, inside support hours;
//   - the system status (kind "status"): a part stopped or works again, the
//     9 AM morning brief and the status page's test alert, from
//     `public.system_status_push()`, to super admins;
//   - a task given on My work (kind "task"): from
//     `public.admin_staff_task_add()`, to the person it is for;
//   - a call due (kind "call"): from `public.staff_calls_ring()`, every minute,
//     to the shop's support person;
//   - the day's list at 9 AM (kind "day"): from `public.staff_day_list()`, to
//     each person with something waiting.
// All call with an `Authorization: Bearer <EDGE_PUSH_SECRET>` header and have
// already picked the recipients (staff with at least one device in
// `admin_push_subscriptions`); this function only builds the message, delivers
// it and drops subscriptions the browser threw away.
//
// Uses the same VAPID keys as `send-order-push`. Inert until they are set.

import webpush from "npm:web-push@3.6.7";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { compose, deliveryOptions, parse, type Payload } from "./payload.ts";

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

Deno.serve(async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const authHeader = req.headers.get("authorization") ?? "";
    if (!EDGE_PUSH_SECRET || authHeader !== `Bearer ${EDGE_PUSH_SECRET}`) {
        return json({ error: "unauthorized" }, 401);
    }
    if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ skipped: "no_vapid" });

    let payload: Payload | null;
    try {
        payload = parse(await req.json());
    } catch {
        return json({ error: "bad_body" }, 400);
    }
    if (!payload) return json({ error: "bad_body" }, 400);
    if (payload.recipients.length === 0) return json({ sent: 0, skipped: "no_recipients" });

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: subs, error } = await sb
        .from("admin_push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .in("admin_user_id", payload.recipients);
    if (error) return json({ error: "load_failed", detail: error.message }, 500);
    if (!subs || subs.length === 0) return json({ sent: 0 });

    const message = JSON.stringify(compose(payload));
    let sent = 0;
    let pruned = 0;
    const failures: string[] = [];
    for (const s of subs) {
        try {
            await webpush.sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                message,
                deliveryOptions(payload),
            );
            sent++;
        } catch (e) {
            const err = e as { statusCode?: number; body?: unknown; message?: string };
            // 404/410: the browser dropped this subscription; forget it.
            if (err.statusCode === 404 || err.statusCode === 410) {
                await sb.from("admin_push_subscriptions").delete().eq("id", s.id);
                pruned++;
            } else {
                const reason = typeof err.body === "string" && err.body.trim() ? err.body.trim() : err.message ?? "";
                failures.push(`status ${err.statusCode ?? "unknown"}${reason ? ` — ${reason.slice(0, 200)}` : ""}`);
            }
        }
    }

    // pg_net keeps this response, so a channel that stops working is visible.
    return json({ sent, pruned, failed: failures.length, failures });
});
