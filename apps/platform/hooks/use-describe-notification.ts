"use client";

// The sentence a notification line says, in the reader's language. Built
// here, not stored: a trigger writes structured columns (`type`,
// `entity_label`, `payload`) precisely so the feed can be rendered in the
// viewer's language (the old `message` column was English prose, which is why
// the feed used to read English inside an Arabic UI). Shared by the feed and
// the «يحتاجك» strip.

import { useCallback } from "react";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { formatBillingDate } from "@/components/settings/billing/billing-format";
import { useStatusLabel } from "@/hooks/use-status-label";
import { usePlayApp } from "@/hooks/use-play-app";
import { useLanguage } from "@/components/providers/language-provider";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { PHOTOS_READY } from "@/lib/product-photos/links";
import { FINANCIAL_MASK, formatIQD } from "@/lib/utils";

export type DescribableNotification = Pick<FeedNotification, "type" | "entity_label" | "payload">;

/** Read a string field out of a notification's structured payload. */
function payloadText(n: DescribableNotification, key: string): string | null {
    const v = n.payload[key];
    return typeof v === "string" && v.length > 0 ? v : null;
}

/** Read a number field out of a notification's structured payload (0 when absent). */
function payloadNumber(n: DescribableNotification, key: string): number {
    const v = n.payload[key];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function useDescribeNotification(): (n: DescribableNotification) => string {
    const { t, language } = useLanguage();
    const { revealed } = useFinancialVisibility();
    // Google Play's copy of the app: wallet lines say how it stands, never to top up (hooks/use-play-app.ts).
    const playApp = usePlayApp();
    const orderStatusLabel = useStatusLabel();

    return useCallback((line: DescribableNotification): string => {
        const money = (amount: number) => (revealed ? formatIQD(amount) : FINANCIAL_MASK);
        /** Which order message a shop's own wording line is about (whatsapp.custom_*). */
        const customWaMessage = (n: DescribableNotification) => {
            const purpose = payloadText(n, "purpose");
            return purpose ? t(`customWa.purpose.${purpose}`) : "";
        };
        /** Who a Prime parcel line is about: the customer, else the order number. */
        const customerOf = (n: DescribableNotification) => payloadText(n, "customer") ?? (n.entity_label || t("notifications.prime.customer"));

        const describe = (n: DescribableNotification): string => {
            const ref = n.entity_label ?? "";
            switch (n.type) {
                case "order.created":
                    return t("notifications.msgCreated", "New order {ref} created", { ref });
                case "order.lead":
                    return t("notifications.msgLead", { ref });
                case "order.status_changed":
                    return t("notifications.msgStatusChanged", "Order {ref} status changed", { ref });
                case "order.updated":
                    return t("notifications.msgUpdated", "Order {ref} was updated", { ref });
                case "order.bulk_status_changed": {
                    // A mass status change arrives as one summary row rather than one
                    // per order, so a bulk action cannot bury the rest of the feed.
                    const count = typeof n.payload.count === "number" ? n.payload.count : 0;
                    const to = payloadText(n, "new_status");
                    return t(
                        "notifications.msgBulkStatus",
                        "{count} orders moved to {status}",
                        { count, status: to ? orderStatusLabel(to) : "" },
                    );
                }
                case "order.shopper_request": {
                    const request = payloadText(n, "request");
                    return t("notifications.msgShopperRequest", { ref, request: request ? t(`orders.shopperRequest.title.${request}`) : "" });
                }
                case "order.sla_breached": {
                    const count = typeof n.payload.count === "number" ? n.payload.count : 0;
                    const hours = typeof n.payload.hours === "number" ? n.payload.hours : 2;
                    return t("notifications.msgSla",
                        "{count} orders waiting more than {hours}h", { count, hours });
                }
                case "inventory.out_of_stock":
                    return t("notifications.msgOutOfStock", "{ref} is out of stock", { ref });
                case "inventory.low_stock": {
                    const stock = typeof n.payload.stock === "number" ? n.payload.stock : 0;
                    return t("notifications.msgLowStock",
                        "{ref} is low — {stock} left", { ref, stock });
                }
                case "inventory.ad_low_stock": {
                    const count = payloadNumber(n, "stock");
                    if (n.payload.closed === true) return t("notifications.msgAdClosed", { ref });
                    if (count <= 0) return t("notifications.msgAdNoStock", { ref });
                    // Sold by the kilo or the metre: the count is of its smallest amounts, not of pieces.
                    return payloadText(n, "unit") ? t("notifications.msgAdStockEnds", { ref }) : t("notifications.msgAdLowStock", { ref, count });
                }
                case "inventory.bulk_low": {
                    const count = typeof n.payload.count === "number" ? n.payload.count : 0;
                    return t("notifications.msgBulkLowStock",
                        "{count} products need restocking", { count });
                }
                case "delivery.export_failed": {
                    const orders = typeof n.payload.order_count === "number" ? n.payload.order_count : 0;
                    return t("notifications.msgExportFailed",
                        "Shipping export to {ref} failed — {count} orders", { ref, count: orders });
                }
                case "finance.wallet_empty":
                    return t(playApp ? "billing.runway.empty" : "notifications.msgWalletEmpty");
                case "finance.wallet_low": {
                    // Since Fermi B3 part 2 the line says how many days of the shop's
                    // own spend are left; older rows only knew the balance was low.
                    const days = n.payload.days;
                    return typeof days === "number" && Number.isFinite(days)
                        ? t("billing.runway.low", { count: days })
                        : t("notifications.msgWalletLow");
                }
                case "billing.renewal_soon": {
                    const due = payloadText(n, "due_at");
                    const short = payloadNumber(n, "short");
                    const vars = {
                        date: due ? formatBillingDate(due, language) : "",
                        price: money(payloadNumber(n, "price")),
                        short: money(short),
                    };
                    if (short <= 0) return t("notifications.billing.renewalSoon", vars);
                    return t(playApp ? "androidApp.play.renewalShort" : "notifications.billing.renewalShort", vars);
                }
                // Staff console trial reminders (trial_reminders_send), and the days a
                // shop with no order gets by itself (give_first_order_days). The Play
                // copy sells nothing, so its lines leave out how to pay.
                case "billing.trial_reminder": {
                    const reminder = payloadText(n, "reminder");
                    if (reminder === "day1_welcome") return t("notifications.trialReminder.welcome");
                    if (reminder === "day3_next_step") {
                        return t(payloadText(n, "step") === "first_product"
                            ? "notifications.trialReminder.firstProduct"
                            : "notifications.trialReminder.firstOrder");
                    }
                    if (reminder === "first_order_days") return t("notifications.trialReminder.firstOrderDays", { count: payloadNumber(n, "days") });
                    if (reminder === "day6_ends_tomorrow") {
                        return t(playApp ? "notifications.trialReminder.endsTomorrowPlay" : "notifications.trialReminder.endsTomorrow");
                    }
                    return t(playApp ? "notifications.trialReminder.lockedPlay" : "notifications.trialReminder.locked");
                }
                case "wallet.topup_approved":
                    return t("notifications.wallet.topupApproved", { amount: money(payloadNumber(n, "amount")) });
                case "wallet.topup_rejected": {
                    // Our team's reason, when they gave one (every refusal since Fermi B3 has one).
                    const reason = payloadText(n, "reason");
                    // Money already in the wallet that staff took back out (admin_receipt_second_look).
                    if (reason && n.payload.taken_back === true) {
                        return t("notifications.wallet.topupTakenBack", { amount: money(payloadNumber(n, "amount")), reason });
                    }
                    return reason
                        ? t("notifications.wallet.topupRejectedReason", { amount: money(payloadNumber(n, "amount")), reason })
                        : t("notifications.wallet.topupRejected", { amount: money(payloadNumber(n, "amount")) });
                }
                case "wallet.auto_refill_failed":
                    return t(
                        n.payload.card_removed === true
                            ? "notifications.wallet.autoRefillCardRemoved"
                            : n.payload.stopped === true ? "notifications.wallet.autoRefillStopped" : "notifications.wallet.autoRefillFailed",
                        { amount: money(payloadNumber(n, "amount")) });
                case "whatsapp.custom_live":
                    return t("notifications.customWa.live", { message: customWaMessage(n) });
                case "whatsapp.custom_rejected":
                    return t(
                        payloadText(n, "by") === "meta" ? "notifications.customWa.rejectedMeta" : "notifications.customWa.rejectedFermi",
                        { message: customWaMessage(n), amount: money(payloadNumber(n, "amount")), reason: payloadText(n, "reason") ?? "" });
                // Staff took a live message down (admin_custom_whatsapp_template_step), with or without a refund.
                case "whatsapp.custom_withdrawn":
                    return t(
                        n.payload.refunded === true ? "notifications.customWa.takenDownRefunded" : "notifications.customWa.takenDown",
                        { message: customWaMessage(n), amount: money(payloadNumber(n, "amount")), reason: payloadText(n, "reason") ?? "" });
                case "customer.review_created": {
                    const rating = typeof n.payload.rating === "number" ? n.payload.rating : null;
                    return t("notifications.msgReview",
                        "New {rating}★ review on {ref}", { rating: rating ?? "?", ref });
                }
                case "customer.question_asked":
                    return t("notifications.msgQuestion", { ref, preview: payloadText(n, "preview") ?? "" });
                case "customer.wish_left":
                    return t("notifications.msgWish", { preview: payloadText(n, "preview") ?? "" });
                case "customer.cart_recovered": {
                    // Since 7 Dec only real comebacks are written, with the buyer's name.
                    const name = payloadText(n, "customer");
                    if (!name) return t("notifications.msgCartRecovered", "An abandoned cart was recovered");
                    return n.payload.after_reminder === true
                        ? t("notifications.cart.afterReminder", { name })
                        : t("notifications.cart.later", { name });
                }
                // The member's name as they had it then; a member with no name has
                // none in the row, and the line says it without one.
                case "team.member_joined": {
                    const name = ref.trim();
                    return name
                        ? t("notifications.msgMemberJoined", "{ref} joined the team", { ref: name })
                        : t("notifications.msgMemberJoinedNoName", "A new teammate joined the team");
                }
                case "team.role_changed": {
                    const name = ref.trim();
                    const to = payloadText(n, "new_role");
                    const role = to ? t(`team.role.${to}`, to) : "";
                    return name
                        ? t("notifications.msgRoleChanged", "{ref}'s role is now {role}", { ref: name, role })
                        : t("notifications.msgRoleChangedNoName", "A teammate's role is now {role}", { role });
                }
                case "team.google_link_made": {
                    const name = ref.trim();
                    return name
                        ? t("notifications.msgGoogleLinkMade", "A Google sign-in link was made for {ref}", { ref: name })
                        : t("notifications.msgGoogleLinkMadeNoName", "A Google sign-in link was made for a teammate");
                }
                case "chat.mention":
                case "chat.message":
                    return payloadText(n, "preview") ?? t("notifications.mentions");
                case "prime.delivered": {
                    const count = payloadNumber(n, "count");
                    const city = payloadText(n, "city");
                    if (count === 1) return t("notifications.prime.deliveredOne", { name: payloadText(n, "customer") ?? ref });
                    return city ? t("notifications.prime.deliveredIn", { count, city }) : t("notifications.prime.delivered", { count });
                }
                case "order.customer_reply":
                    return t(`notifications.reply.${payloadText(n, "reason")}`, { name: customerOf(n) });
                case "prime.returning":
                    return t(n.payload?.attempt_failed === true ? "notifications.prime.attemptFailed" : "notifications.prime.returning", { name: customerOf(n) });
                case "prime.cancelled":
                    return t("notifications.prime.cancelled", { name: customerOf(n) });
                case "prime.price_changed":
                    return t("notifications.prime.priceChanged", { name: customerOf(n) });
                case "prime.partial":
                    return t("notifications.prime.partial", { name: customerOf(n) });
                case "prime.payment": {
                    const line = t("notifications.prime.payment", { amount: money(payloadNumber(n, "amount")) });
                    const parcels = payloadNumber(n, "parcels");
                    if (parcels === 0) return line;
                    return `${line} · ${t("notifications.prime.paymentMatch", { matched: payloadNumber(n, "matched"), different: payloadNumber(n, "different") })}`;
                }
                case "prime.ticket_reply": {
                    const preview = payloadText(n, "preview");
                    return preview
                        ? t("notifications.prime.ticketReply", { name: customerOf(n), preview })
                        : t("notifications.prime.ticketReplyNoText", { name: customerOf(n) });
                }
                case "prime.link_done":
                    return t("notifications.prime.linkDone");
                case PHOTOS_READY: {
                    const count = payloadNumber(n, "products");
                    return count > 1 ? t("notifications.photosReadyMany", { count }) : t("notifications.photosReady", { name: ref });
                }
                case "wholesale.asked":
                    return t("notifications.wholesale.asked", { name: ref, amount: money(payloadNumber(n, "amount")) });
                case "wholesale.agreed":
                    return t("notifications.wholesale.agreed", { name: ref });
                case "wholesale.plan":
                    return t("notifications.wholesale.plan", { name: ref, amount: money(payloadNumber(n, "amount")) });
                case "wholesale.differs":
                    return t("notifications.wholesale.differs", { name: ref });
                case "support.reply":
                    return t("notifications.support.reply", { preview: payloadText(n, "preview") ?? "" });
                case "support.solved":
                    return t("notifications.support.solved");
                case "prime.daily":
                    return t("notifications.prime.daily", {
                        delivered: payloadNumber(n, "delivered"),
                        returning: payloadNumber(n, "returning"),
                        cash: money(payloadNumber(n, "collected")),
                    });
                default:
                    return payloadText(n, "preview") ?? n.type;
            }
        };

        return describe(line);
    }, [t, language, revealed, playApp, orderStatusLabel]);
}
