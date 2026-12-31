// supabase/functions/send-staff-push/payload.ts
//
// What a staff push says, read from the body the database posts and written
// as the notification the console's service worker shows. No Deno or npm
// imports, so the console's tests read it as it ships
// (apps/admin/lib/staff-push-payload.test.ts checks every kind the
// migrations send).

/** A call's topic (support_tasks.topic) as the alert says it. */
const CALL_TOPICS: Record<string, string> = {
    setup: "The shop asked for help setting up.",
    renewal_no_orders: "Turned renewal off: no orders came.",
    renewal_price: "Turned renewal off: the price.",
    renewal_too_hard: "Turned renewal off: too hard to use.",
    renewal_closing: "Turned renewal off: closing the shop.",
    renewal_other: "Turned renewal off: another reason.",
    renewal_unsaid: "Turned renewal off and did not say why.",
};
const callWords = (topic: string): string => CALL_TOPICS[topic] ?? "The shop is waiting for this call.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SupportPushPayload {
    kind: "new" | "late";
    caseId: string;
    shop: string;
    sender: string;
    preview: string;
    waitedMin: number;
    recipients: string[];
}

export interface WeeklyPayload {
    kind: "weekly";
    opened: number;
    firstReplyMedianS: number | null;
    solved: number;
    ratedNo: number;
    recipients: string[];
}

/**
 * A transfer receipt waiting on Payments (money desk q6): one new receipt
 * (topup_notify_staff, count 1), or the receipts no phone heard about yet,
 * named by the oldest (topup_alert_waiting, every 5 minutes).
 */
export interface ReceiptPayload {
    kind: "receipt";
    requestId: string;
    count: number;
    shop: string;
    amountIqd: number;
    method: string;
    recipients: string[];
}

/**
 * The system status (system_status_push): a part of Fermi stopped or works
 * again, the 9 AM morning brief, or the status page's test alert. The
 * database words it; the tag keeps one notification per part.
 */
export interface StatusPayload {
    kind: "status";
    title: string;
    body: string;
    tag: string;
    recipients: string[];
}

/**
 * A task a super admin gave a staff member on My work (admin_staff_task_add),
 * to that person. Opens My work, where the task sits on top marked "from Ali".
 */
export interface TaskPayload {
    kind: "task";
    taskId: string;
    title: string;
    from: string;
    recipients: string[];
}

/**
 * A call due on My work (staff_calls_ring): a promised call 10 minutes
 * before its time, or a new shop's welcome call, to the shop's support person.
 */
export interface CallPayload {
    kind: "call";
    taskId: string;
    tenantId: string;
    welcome: boolean;
    shop: string;
    topic: string;
    /** Baghdad wall clock, "11:30". */
    dueTime: string;
    recipients: string[];
}

/** What waits for one person today (staff_day_list, 9 AM Baghdad). */
export interface DayPayload {
    kind: "day";
    name: string;
    tasks: number;
    calls: number;
    chats: number;
    receipts: number;
    shops: number;
    recipients: string[];
}

/**
 * A new shop that signed itself up (staff_signup_alert, on the owner's first
 * membership), to super admins. Opens the phone app's Sign-ups page.
 */
export interface SignupPayload {
    kind: "signup";
    tenantId: string;
    shop: string;
    /** The merchant number, as "100201". */
    code: string;
    city: string;
    /** business_types ids. */
    trades: string[];
    /** tenants.signup_source. */
    door: string;
    recipients: string[];
}

export type Payload =
    | SignupPayload
    | SupportPushPayload
    | WeeklyPayload
    | ReceiptPayload
    | StatusPayload
    | TaskPayload
    | CallPayload
    | DayPayload;

/** The notification the service worker shows. */
export interface StaffNotification {
    title: string;
    body: string;
    url: string;
    tag: string;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

export function parse(raw: unknown): Payload | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const recipients = Array.isArray(r.recipients)
        ? r.recipients.filter((id): id is string => typeof id === "string" && UUID_RE.test(id))
        : [];
    if (r.kind === "signup") {
        const tenantId = str(r.tenant_id);
        if (!UUID_RE.test(tenantId)) return null;
        return {
            kind: "signup",
            tenantId,
            shop: str(r.shop).slice(0, 80),
            code: str(r.code).slice(0, 12),
            city: str(r.city).slice(0, 40),
            trades: Array.isArray(r.trades) ? r.trades.filter((t): t is string => typeof t === "string") : [],
            door: str(r.door),
            recipients,
        };
    }
    if (r.kind === "weekly") {
        return {
            kind: "weekly",
            opened: count(r.opened),
            firstReplyMedianS:
                typeof r.first_reply_median_s === "number" && Number.isFinite(r.first_reply_median_s)
                    ? Math.max(0, r.first_reply_median_s)
                    : null,
            solved: count(r.solved),
            ratedNo: count(r.rated_no),
            recipients,
        };
    }
    if (r.kind === "status") {
        const title = str(r.title).slice(0, 80);
        if (!title) return null;
        const tag = str(r.tag);
        return {
            kind: "status",
            title,
            body: str(r.body).slice(0, 240),
            tag: /^[a-z0-9_:-]{1,60}$/.test(tag) ? tag : "status",
            recipients,
        };
    }
    if (r.kind === "task") {
        const taskId = str(r.task_id);
        const title = str(r.title).slice(0, 200);
        if (!UUID_RE.test(taskId) || !title) return null;
        return { kind: "task", taskId, title, from: str(r.from).slice(0, 80), recipients };
    }
    if (r.kind === "call") {
        const taskId = str(r.task_id);
        const tenantId = str(r.tenant_id);
        if (!UUID_RE.test(taskId) || !UUID_RE.test(tenantId)) return null;
        return {
            kind: "call",
            taskId,
            tenantId,
            welcome: r.call_kind === "welcome_call",
            shop: str(r.shop),
            topic: str(r.topic).slice(0, 140),
            dueTime: str(r.due_time).slice(0, 5),
            recipients,
        };
    }
    if (r.kind === "day") {
        return {
            kind: "day",
            name: str(r.name).slice(0, 80),
            tasks: count(r.tasks),
            calls: count(r.calls),
            chats: count(r.chats),
            receipts: count(r.receipts),
            shops: count(r.shops),
            recipients,
        };
    }
    if (r.kind === "receipt") {
        const requestId = str(r.request_id);
        if (!UUID_RE.test(requestId)) return null;
        return {
            kind: "receipt",
            requestId,
            count: Math.max(1, count(r.count)),
            shop: str(r.shop),
            amountIqd: count(r.amount_iqd),
            method: str(r.method),
            recipients,
        };
    }
    const caseId = str(r.case_id);
    if (!UUID_RE.test(caseId)) return null;
    return {
        kind: r.kind === "late" ? "late" : "new",
        caseId,
        shop: str(r.shop),
        sender: str(r.sender),
        preview: str(r.preview),
        waitedMin: count(r.waited_min),
        recipients,
    };
}

/** "45 s", "3 min", "1 h 20 min" for the weekly first-reply time. */
function duration(seconds: number): string {
    const whole = Math.round(seconds);
    if (whole < 60) return `${whole} s`;
    const minutes = Math.round(whole / 60);
    if (minutes < 60) return `${minutes} min`;
    const rest = minutes % 60;
    return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

/** What a shop sells, in English: the ids of packages/shared/src/business-type-labels.ts. */
const TRADE_WORDS: Record<string, string> = {
    clothing: "Clothes, shoes & bags",
    perfume: "Perfume",
    beauty: "Makeup & skincare",
    electronics: "Phones & electronics",
    home: "Furniture & home",
    car: "Car accessories",
    toys: "Toys & kids",
    books: "Books & stationery",
    accessories: "Watches & accessories",
    food: "Food, coffee & sweets",
    gifts: "Flowers & gifts",
    booking: "Salon or clinic (appointments)",
    other: "Something else",
};

const DOOR_WORDS: Record<string, string> = { ad: "from an ad", link: "from a link", direct: "came directly" };

const METHOD_WORDS: Record<string, string> = { qi_card: "Qi Card", zain_cash: "Zain Cash" };

/** "25,000 IQD by Qi Card", as the Receipts tab says it. */
function receiptMoney(p: ReceiptPayload): string {
    const how = METHOD_WORDS[p.method];
    return `${p.amountIqd.toLocaleString("en-US")} IQD${how ? ` by ${how}` : ""}`;
}

/** "2 receipts, 1 call", the empty kinds left out. */
function dayParts(p: DayPayload): string {
    const parts: [number, string, string][] = [
        [p.tasks, "task", "tasks"],
        [p.calls, "call", "calls"],
        [p.chats, "chat", "chats"],
        [p.receipts, "receipt", "receipts"],
        [p.shops, "shop in trouble", "shops in trouble"],
    ];
    return parts
        .filter(([n]) => n > 0)
        .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
        .join(", ");
}

/** Staff console copy is English, like the rest of the console. */
export function compose(p: Payload): StaffNotification {
    if (p.kind === "signup") {
        const trades = p.trades.map((id) => TRADE_WORDS[id]).filter(Boolean).join(", ");
        const facts = [p.code && `#${p.code}`, trades, p.city, DOOR_WORDS[p.door]].filter(Boolean).join(" · ");
        return {
            title: p.shop ? `New shop · ${p.shop}` : "New shop signed up",
            body: facts || "Tap to see it.",
            url: "/signups",
            // One notification per shop: two sign-ups stay two.
            tag: `signup:${p.tenantId}`,
        };
    }
    if (p.kind === "weekly") {
        const reply = p.firstReplyMedianS === null ? "no replies yet" : `first reply ${duration(p.firstReplyMedianS)}`;
        return {
            title: "Support this week",
            body: `${p.opened} questions · ${reply} · ${p.solved} solved · ${p.ratedNo} said not solved`,
            url: "/support?view=scoreboard",
            tag: "support-weekly",
        };
    }
    if (p.kind === "status") {
        return { title: p.title, body: p.body, url: "/status", tag: p.tag };
    }
    if (p.kind === "task") {
        return {
            title: p.from ? `New task from ${p.from}` : "New task",
            body: p.title,
            url: "/my-work",
            tag: `task:${p.taskId}`,
        };
    }
    if (p.kind === "call") {
        if (p.welcome) {
            return {
                title: p.shop ? `New shop · ${p.shop}` : "New shop",
                body: "Call the owner and set the shop up together.",
                url: `/setup?shop=${p.tenantId}`,
                tag: `call:${p.taskId}`,
            };
        }
        return {
            title: `Call at ${p.dueTime}${p.shop ? ` · ${p.shop}` : ""}`,
            body: callWords(p.topic),
            url: "/my-work",
            tag: `call:${p.taskId}`,
        };
    }
    if (p.kind === "day") {
        const total = p.tasks + p.calls + p.chats + p.receipts + p.shops;
        return {
            title: `Good morning${p.name ? ` ${p.name}` : ""}: ${total} ${total === 1 ? "thing" : "things"} today`,
            body: dayParts(p),
            url: "/my-work",
            tag: "day-list",
        };
    }
    if (p.kind === "receipt") {
        if (p.count > 1) {
            return {
                title: `${p.count} receipts waiting`,
                body: `Oldest: ${p.shop ? `${p.shop}, ` : ""}${receiptMoney(p)}`,
                url: "/payments",
                // The sweep's summary replaces the last one instead of stacking.
                tag: "receipts-waiting",
            };
        }
        return {
            title: p.shop ? `New receipt · ${p.shop}` : "New receipt",
            body: receiptMoney(p),
            url: "/payments",
            tag: `receipt:${p.requestId}`,
        };
    }
    if (p.kind === "late") {
        return {
            title: `No reply for ${p.waitedMin} min${p.shop ? ` · ${p.shop}` : ""}`,
            body: [p.sender, p.preview].filter(Boolean).join(": ") || "A merchant is still waiting for a reply.",
            url: `/support?case=${p.caseId}`,
            tag: `support-late:${p.caseId}`,
        };
    }
    return {
        title: p.shop ? `Support · ${p.shop}` : "Support · new message",
        body: [p.sender, p.preview].filter(Boolean).join(": ") || "A merchant is waiting for a reply.",
        url: `/support?case=${p.caseId}`,
        // One notification per conversation: a second message replaces the
        // first instead of stacking, and still rings (renotify in the worker).
        tag: `support:${p.caseId}`,
    };
}

/**
 * How long a push waits for a phone that is off: a new shop a day, the weekly
 * report, the morning brief and the day's list half a day, alerts an hour.
 */
export function deliveryOptions(p: Payload): { TTL: number; urgency: "normal" | "high" } {
    if (p.kind === "signup") return { TTL: 24 * 60 * 60, urgency: "high" };
    const report = p.kind === "weekly" || p.kind === "day" || (p.kind === "status" && p.tag === "morning-brief");
    return report ? { TTL: 12 * 60 * 60, urgency: "normal" } : { TTL: 60 * 60, urgency: "high" };
}
