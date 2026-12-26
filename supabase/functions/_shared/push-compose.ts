// supabase/functions/_shared/push-compose.ts
//
// What a pop-up says, on the computer (send-order-push) and, for «يحتاجك» and
// team notes, on the phone (send-app-alert), so both say the same words. Since
// 7 Dec 2026 (concept B) the database sends only what RINGS (public.push_rings):
// new orders, every status move, things that need someone, mentions, support
// replies, people joining the shop. Each one is worded in the merchant app's
// Iraqi Arabic, with no emojis and no raw status codes, and an order pop-up
// carries what the phone card carries: amount, customer, place, product.
//
// No Deno or npm imports, so the platform's tests read it as it ships
// (apps/platform/lib/order-push-compose.test.ts).

export type Locale = "ar" | "en";

export interface DispatchPayload {
    notification_id?: string;
    tenant_id?: string;
    type?: string;
    category?: string;
    actor_name?: string | null;
    entity_type?: string | null;
    entity_id?: string | null;
    entity_label?: string | null;
    payload?: Record<string, unknown> | null;
    priority?: string | null;
    recipients?: string[];
}

/** The order fields a pop-up shows, read by the function for order rows. */
export interface OrderFacts {
    order_id: string;
    customer_name?: string | null;
    city?: string | null;
    price?: number | null;
    delivery_fee?: number | null;
    items?: unknown[] | null;
}

export interface PushAction {
    action: string;
    title: string;
}

export interface Composed {
    title: string;
    body: string;
    url: string;
    actions: PushAction[];
}

const COPY = {
    ar: {
        open: "افتح",
        reply: "رد",
        customer: "الزبون",
        more: (n: number) => `و${n} غيره`,
        iqd: "د.ع",
        newOrder: "طلب جديد",
        newOrderAmount: (a: string) => `طلب جديد · ${a}`,
        customerCancelled: (w: string) => `${w} لغى على الواتساب`,
        rejected: (w: string) => `${w} رفض الطلب عند الباب`,
        returning: (w: string) => `طلب ${w} راجع للمحل`,
        status: {
            contacted: (w: string) => `اندزت رسالة التأكيد لـ ${w}`,
            customerConfirmed: (w: string) => `${w} أكّد على الواتساب`,
            confirmed: (w: string) => `تأكّد طلب ${w}`,
            noResponse: (w: string) => `${w} ما رد`,
            cancelled: (w: string) => `انلغى طلب ${w}`,
            inTransit: (w: string) => `طلب ${w} صار عند المندوب`,
            delivered: (w: string) => `وصل طلب ${w}`,
            completed: (w: string) => `خلص طلب ${w}`,
            backToNew: (w: string) => `طلب ${w} رجع جديد`,
            other: (w: string) => `تغيّرت حالة طلب ${w}`,
        },
        bulk: (c: number, s: string) => s ? `${c} طلب صار ${s}` : `تغيّرت حالة ${c} طلب`,
        bulkTitle: "تحديث عدة طلبات",
        statusWord: {
            new: "جديد", contacted: "بانتظار الرد", confirmed: "مؤكد", no_response: "ما رد",
            cancelled: "ملغي", in_transit: "عند المندوب", delivered: "واصل", completed: "مكتمل",
            rejected: "مرفوض عند الباب", return_pending: "راجع للمحل",
        } as Record<string, string>,
        waiting: "طلبات تنتظرك",
        untouched: (c: number, h: number) => `${c} طلب ما أحد لمسه من ${h} ساعة`,
        outOfStock: "خلص المخزون",
        ranOut: (r: string) => `${r} خلص`,
        lowStock: "المخزون قليل",
        leftOf: (r: string, n: number) => `${r} باقي منه ${n}`,
        needRestock: (c: number) => `${c} منتج يحتاج تعبئة`,
        adLowStock: (r: string) => `إعلان ${r} شغّال وبضاعته تخلص`,
        adLowStockBody: (n: number, ends: string) =>
            `باقي ${n === 1 ? "قطعة وحدة" : n === 2 ? "قطعتين" : n <= 10 ? `${n} قطع` : `${n} قطعة`}، ${ends}`,
        adStockEnds: (d: number) => d <= 0 ? "تخلص اليوم" : `تخلص خلال ${d === 1 ? "يوم" : d === 2 ? "يومين" : `${d} أيام`} تقريباً`,
        adNoStock: (r: string) => `إعلان ${r} شغّال وما باقي منه شي`,
        adNoStockBody: "المتجر بعده ياخذ طلبات عليه",
        adClosed: (r: string) => `إعلان ${r} شغّال والمتجر يعرضه خلصان`,
        adClosedBody: "كل دينار يصرفه هسه رايح بلاش",
        exportFailed: "ما انرسلت الطلبات لشركة التوصيل",
        notSent: (r: string, c: number) => r ? `${r}: ${c} طلب ما انرسل` : `${c} طلب ما انرسل`,
        walletEmpty: "المحفظة خلصت",
        walletEmptyBody: "الطلبات الجديدة توقف لحد ما تنشحن",
        walletLow: "المحفظة قربت تخلص",
        balance: (n: string) => `الرصيد ${n}`,
        refillFailed: "ما انشحنت المحفظة تلقائياً",
        refillFailedBody: "افتح الفوترة وشوف طريقة الدفع",
        templateRejected: "انرفض قالب الواتساب",
        templateRejectedBody: "افتح القوالب وشوف السبب",
        primeReturning: "طرد راجع",
        primeReturningBody: (n: string) => `طرد ${n} راجع للمحل`,
        primeAttempt: "ما انسلم الطرد",
        primeAttemptBody: (n: string) => `ما كدر المندوب يسلّم طرد ${n} · اتصل بالزبون`,
        customerReply: "الزبون رد بالواتساب",
        customerReplyBody: {
            reply_wants_cancel: (n: string) => `${n} يريد يلغي بعد ما تأكد طلبه · اتصل بيه`,
            reply_wants_confirm: (n: string) => `${n} أكّد بعد ما انسد طلبه · راجعه`,
            reply_discount_check: (n: string) => `${n} وافق على الخصم · راجع سعر الطلب`,
            reply_deliver_again: (n: string) => `${n} يريد التوصيل مرة ثانية`,
        } as Record<string, (n: string) => string>,
        primeCancelled: "Prime لغت طرد",
        primeCancelledBody: (n: string) => `طرد ${n} · شوف شنو صار`,
        primePriceChanged: "وصل بسعر غير",
        primePriceChangedBody: (n: string) => `طلب ${n} وصل بسعر جديد · راجعه`,
        primePartial: "وصل جزء من الطلب",
        primePartialBody: (n: string) => `طلب ${n} وصل ناقص · راجعه`,
        primeTicket: "رد عليك Prime",
        primeTicketBody: "افتح التذكرة حتى تقرأ الرد",
        mentioned: (w: string) => w ? `${w} ذكرك` : "أحد ذكرك",
        mentionedBody: "افتح المحادثة",
        supportReply: "رد عليك دعم Fermi",
        supportReplyBody: "افتح المحادثة حتى تقرأ الرد",
        photosReady: "صورك جاهزة",
        photosReadyBody: (r: string, n: number) => r ? `صور ${r} جاهزة، شوفها واختار` : `صور ${n === 2 ? "منتجين" : n <= 10 ? `${n} منتجات` : `${n} منتج`} جاهزة، شوفها واختار`,
        joined: "واحد جديد دخل للمتجر",
        joinedBody: (r: string) => r ? `${r} صار وياكم بالفريق` : "عضو جديد صار وياكم بالفريق",
        roleChanged: "تغيّرت صلاحية بالفريق",
        roleBody: (r: string, x: string) => r ? `${r} صار ${x}` : `واحد من الفريق صار ${x}`,
        roles: { admin: "مدير", employee: "موظف", viewer: "مشاهد" } as Record<string, string>,
        summary: "خلاصتك",
        summaryBody: (n: number) => `${n} شي جديد`,
        fallback: "شي جديد بالمتجر",
    },
    en: {
        open: "Open",
        reply: "Reply",
        customer: "Customer",
        more: (n: number) => `+${n} more`,
        iqd: "IQD",
        newOrder: "New order",
        newOrderAmount: (a: string) => `New order · ${a}`,
        customerCancelled: (w: string) => `${w} cancelled on WhatsApp`,
        rejected: (w: string) => `${w} refused the order at the door`,
        returning: (w: string) => `${w}'s order is coming back`,
        status: {
            contacted: (w: string) => `Confirmation message sent to ${w}`,
            customerConfirmed: (w: string) => `${w} confirmed on WhatsApp`,
            confirmed: (w: string) => `${w}'s order confirmed`,
            noResponse: (w: string) => `${w} didn't answer`,
            cancelled: (w: string) => `${w}'s order cancelled`,
            inTransit: (w: string) => `${w}'s order is with the courier`,
            delivered: (w: string) => `Delivered to ${w}`,
            completed: (w: string) => `${w}'s order completed`,
            backToNew: (w: string) => `${w}'s order is new again`,
            other: (w: string) => `${w}'s order changed`,
        },
        bulk: (c: number, s: string) => s ? `${c} orders moved to ${s}` : `${c} orders changed`,
        bulkTitle: "Several orders updated",
        statusWord: {
            new: "new", contacted: "waiting for reply", confirmed: "confirmed", no_response: "no answer",
            cancelled: "cancelled", in_transit: "with the courier", delivered: "delivered", completed: "completed",
            rejected: "refused at the door", return_pending: "coming back",
        } as Record<string, string>,
        waiting: "Orders waiting for you",
        untouched: (c: number, h: number) => `${c} orders untouched for ${h}h`,
        outOfStock: "Out of stock",
        ranOut: (r: string) => `${r} ran out`,
        lowStock: "Low stock",
        leftOf: (r: string, n: number) => `${r}: ${n} left`,
        needRestock: (c: number) => `${c} products need restocking`,
        adLowStock: (r: string) => `The ${r} ad is running and its stock is ending`,
        adLowStockBody: (n: number, ends: string) => `${n} ${n === 1 ? "piece" : "pieces"} left. ${ends}`,
        adStockEnds: (d: number) => d <= 0 ? "Gone today" : `Gone in about ${d} ${d === 1 ? "day" : "days"}`,
        adNoStock: (r: string) => `The ${r} ad is running with none left`,
        adNoStockBody: "Your store still takes orders for it",
        adClosed: (r: string) => `The ${r} ad is running and your store shows it as sold out`,
        adClosedBody: "Every dinar it spends now is wasted",
        exportFailed: "Orders not sent to the courier",
        notSent: (r: string, c: number) => r ? `${r}: ${c} orders not sent` : `${c} orders not sent`,
        walletEmpty: "Wallet empty",
        walletEmptyBody: "New orders stop until it is topped up",
        walletLow: "Wallet running low",
        balance: (n: string) => `Balance ${n}`,
        refillFailed: "Automatic top-up failed",
        refillFailedBody: "Open billing and check the payment method",
        templateRejected: "WhatsApp template rejected",
        templateRejectedBody: "Open templates to see why",
        primeReturning: "Parcel coming back",
        primeReturningBody: (n: string) => `${n}'s parcel is coming back`,
        primeAttempt: "Parcel not delivered",
        primeAttemptBody: (n: string) => `Delivery to ${n} failed · call the customer`,
        customerReply: "Customer replied on WhatsApp",
        customerReplyBody: {
            reply_wants_cancel: (n: string) => `${n} wants to cancel a confirmed order · call them`,
            reply_wants_confirm: (n: string) => `${n} confirmed after the order was closed · check it`,
            reply_discount_check: (n: string) => `${n} accepted the discount · check the order's price`,
            reply_deliver_again: (n: string) => `${n} wants the order delivered again`,
        } as Record<string, (n: string) => string>,
        primeCancelled: "Prime cancelled a parcel",
        primeCancelledBody: (n: string) => `${n}'s parcel · check what happened`,
        primePriceChanged: "Delivered at a new price",
        primePriceChangedBody: (n: string) => `${n}'s order delivered at a new price · check it`,
        primePartial: "Partly delivered",
        primePartialBody: (n: string) => `${n}'s order partly delivered · check it`,
        primeTicket: "Prime replied",
        primeTicketBody: "Open the ticket to read the reply",
        mentioned: (w: string) => w ? `${w} mentioned you` : "You were mentioned",
        mentionedBody: "Open the chat",
        supportReply: "Fermi support replied",
        supportReplyBody: "Open the chat to read the reply",
        photosReady: "Your photos are ready",
        photosReadyBody: (r: string, n: number) => r ? `Photos of ${r} are ready to choose from` : `Photos of ${n} products are ready to choose from`,
        joined: "Someone joined your shop",
        joinedBody: (r: string) => r ? `${r} joined the team` : "A new teammate joined the team",
        roleChanged: "A teammate's access changed",
        roleBody: (r: string, x: string) => r ? `${r} is now ${x}` : `A teammate is now ${x}`,
        roles: { admin: "Admin", employee: "Employee", viewer: "Viewer" } as Record<string, string>,
        summary: "Your summary",
        summaryBody: (n: number) => `${n} new things`,
        fallback: "New activity in your shop",
    },
} as const;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Whole dinars with commas, as the app shows them. */
export const iqd = (n: number, locale: Locale) =>
    `${Math.round(n).toLocaleString("en-US")} ${COPY[locale].iqd}`;

/**
 * What the customer pays, as the order's card says: `price` is the items after
 * the discount, delivery comes on top. Blank for money going back (a refund)
 * and for an order that costs nothing.
 */
export function orderAmount(order: Pick<OrderFacts, "price" | "delivery_fee"> | null, locale: Locale): string {
    const items = num(order?.price);
    const total = items + num(order?.delivery_fee);
    return items >= 0 && total > 0 ? iqd(total, locale) : "";
}

/** "Envoy ×2 و1 غيره": the first product and how many more. */
function productLine(items: unknown[] | null | undefined, locale: Locale): string {
    const named = (items ?? []).flatMap((raw) => {
        if (typeof raw !== "object" || raw === null) return [];
        const r = raw as Record<string, unknown>;
        const name = str(r.name);
        return name ? [{ name, quantity: num(r.quantity) }] : [];
    });
    const first = named[0];
    if (!first) return "";
    const line = first.quantity > 1 ? `${first.name} ×${first.quantity}` : first.name;
    return named.length > 1 ? `${line} ${COPY[locale].more(named.length - 1)}` : line;
}

/** The types that open one order. The function reads that order for them. */
export function needsOrder(n: DispatchPayload): boolean {
    return n.entity_type === "order" && !!n.entity_id
        && (n.type === "order.created" || n.type === "order.status_changed");
}

/** One notification -> the title, body, target and buttons a person sees. */
export function compose(n: DispatchPayload, locale: Locale = "ar", order: OrderFacts | null = null): Composed {
    const t = COPY[locale] ?? COPY.ar;
    const p = n.payload ?? {};
    const ref = str(n.entity_label);
    const open: PushAction[] = [{ action: "open", title: t.open }];
    const orderUrl = n.entity_id ? `/orders?order=${encodeURIComponent(n.entity_id)}` : "/orders";

    const who = str(order?.customer_name) || str(p.customer) || t.customer;
    const amount = orderAmount(order, locale);
    const place = str(order?.city);
    const product = productLine(order?.items, locale);

    switch (n.type) {
        case "order.created":
            return {
                title: amount ? t.newOrderAmount(amount) : t.newOrder,
                body: [[who, place].filter(Boolean).join(" · "), product].filter(Boolean).join("\n") || ref,
                url: orderUrl,
                actions: open,
            };
        case "order.status_changed": {
            const from = str(p.old_status);
            const to = str(p.new_status);
            const bot = str(n.actor_name) === "Automation";
            const byCustomer = bot && ["new", "contacted", "no_response"].includes(from);
            const title = to === "rejected" ? t.rejected(who)
                : to === "return_pending" ? t.returning(who)
                : to === "cancelled" ? (byCustomer ? t.customerCancelled(who) : t.status.cancelled(who))
                : to === "confirmed" ? (byCustomer ? t.status.customerConfirmed(who) : t.status.confirmed(who))
                : to === "contacted" ? t.status.contacted(who)
                : to === "no_response" ? t.status.noResponse(who)
                : to === "in_transit" ? t.status.inTransit(who)
                : to === "delivered" ? t.status.delivered(who)
                : to === "completed" ? t.status.completed(who)
                : to === "new" ? t.status.backToNew(who)
                : t.status.other(who);
            // A teammate's move says who did it; the bot and Prime do not.
            const by = bot ? "" : str(n.actor_name);
            return {
                title,
                body: [amount, place, product, by].filter(Boolean).join(" · ") || ref,
                url: orderUrl,
                actions: open,
            };
        }
        case "order.bulk_status_changed": {
            const to = str(p.new_status);
            return {
                title: t.bulkTitle,
                body: t.bulk(num(p.count), t.statusWord[to] ?? ""),
                url: "/orders",
                actions: open,
            };
        }
        case "order.sla_breached":
            return { title: t.waiting, body: t.untouched(num(p.count), num(p.hours)), url: "/orders", actions: open };
        case "inventory.out_of_stock":
            return { title: t.outOfStock, body: t.ranOut(ref), url: "/products", actions: open };
        case "inventory.low_stock":
        case "inventory.low":
            return { title: t.lowStock, body: t.leftOf(ref, num(p.stock)), url: "/products", actions: open };
        case "inventory.ad_low_stock": {
            const left = num(p.stock);
            const ends = t.adStockEnds(num(p.days));
            // Sold by the kilo or the metre (p.unit): the count is of its smallest amounts, not of pieces.
            const [title, body] = p.closed === true ? [t.adClosed(ref), t.adClosedBody]
                : left <= 0 ? [t.adNoStock(ref), t.adNoStockBody]
                : [t.adLowStock(ref), str(p.unit) ? ends : t.adLowStockBody(left, ends)];
            return { title, body, url: "/ads", actions: open };
        }
        case "inventory.bulk_low":
            return { title: t.lowStock, body: t.needRestock(num(p.count)), url: "/products", actions: open };
        case "delivery.export_failed":
            return { title: t.exportFailed, body: t.notSent(ref, num(p.order_count)), url: "/orders", actions: open };
        case "finance.wallet_empty":
            return { title: t.walletEmpty, body: t.walletEmptyBody, url: "/settings", actions: open };
        case "finance.wallet_low":
            return { title: t.walletLow, body: t.balance(iqd(num(p.balance), locale)), url: "/settings", actions: open };
        case "wallet.auto_refill_failed":
            return { title: t.refillFailed, body: t.refillFailedBody, url: "/settings", actions: open };
        case "whatsapp.custom_rejected":
            return { title: t.templateRejected, body: t.templateRejectedBody, url: "/settings", actions: open };
        case "prime.returning":
        case "prime.cancelled":
        case "prime.price_changed":
        case "prime.partial": {
            const name = str(p.customer) || ref;
            const [title, body] = n.type === "prime.returning" && p.attempt_failed === true ? [t.primeAttempt, t.primeAttemptBody(name)]
                : n.type === "prime.returning" ? [t.primeReturning, t.primeReturningBody(name)]
                : n.type === "prime.cancelled" ? [t.primeCancelled, t.primeCancelledBody(name)]
                : n.type === "prime.price_changed" ? [t.primePriceChanged, t.primePriceChangedBody(name)]
                : [t.primePartial, t.primePartialBody(name)];
            return { title, body, url: orderUrl, actions: open };
        }
        case "order.customer_reply": {
            const name = str(p.customer) || ref;
            return { title: t.customerReply, body: t.customerReplyBody[str(p.reason)]?.(name) ?? name, url: orderUrl, actions: open };
        }
        case "prime.ticket_reply":
            return { title: t.primeTicket, body: str(p.preview) || t.primeTicketBody, url: "/prime", actions: open };
        case "chat.mention":
        case "chat.message":
            return {
                title: t.mentioned(str(n.actor_name)),
                body: str(p.preview).slice(0, 140) || t.mentionedBody,
                url: "/",
                actions: [{ action: "open", title: t.reply }],
            };
        case "support.reply":
            return {
                title: t.supportReply,
                body: str(p.preview) || t.supportReplyBody,
                url: "/?support=open",
                actions: [{ action: "open", title: t.reply }],
            };
        // Professional photos a merchant asked for (public.tell_photos_ready).
        case "product.photos_ready":
            return { title: t.photosReady, body: t.photosReadyBody(ref, num(p.products)), url: "/products/photos?step=ready", actions: open };
        // A member with no name has none in the row (20261129205304).
        case "team.member_joined":
            return { title: t.joined, body: t.joinedBody(ref), url: "/team", actions: open };
        case "team.role_changed": {
            const role = str(p.new_role);
            return { title: t.roleChanged, body: t.roleBody(ref, t.roles[role] ?? role), url: "/team", actions: open };
        }
        case "digest":
            return { title: t.summary, body: t.summaryBody(num(p.count)), url: "/", actions: [] };
        default:
            return { title: "Fermi", body: ref || t.fallback, url: "/", actions: [] };
    }
}
