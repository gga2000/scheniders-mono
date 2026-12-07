// =============================================
// AUTOMATIC WHATSAPP: IS IT REALLY GOING OUT?
//
// The orders-page switch used to stay green while nothing went out (Interakt
// refused every send from 29 Nov to 3 Dec 2026). This says why a shop's
// automatic messages are not leaving, from the same checks the send path
// makes, plus the shop's last few automatic sends. Pure, no I/O; the route
// (api/settings/auto-send/status) gathers the facts.
// =============================================

import { z } from "zod";

/** Sources of the automatic sends in whatsapp_logs.payload.source. */
export const AUTOMATIC_SEND_SOURCES = ["dispatch-event", "auto_follow_up", "prime-failed-notice"] as const;

/** This many automatic sends failing in a row is a problem, not bad luck with one number. */
export const FAILING_STREAK = 3;

/** whatsapp_send_check's answer for the shop (lib/whatsapp-wallet). */
export type SendCheck = "ok" | "wallet_empty" | "trial_cap" | "paused" | "demo" | "unknown_shop";

export type AutoSendProblem =
    /** The demo store never sends (Fermi B13). */
    | "demo"
    /** The shop is not let through on the shared WhatsApp number yet. */
    | "not_set_up"
    /** Staff or the failure guard paused the shop's messages. */
    | "paused"
    | "wallet_empty"
    | "trial_cap"
    /** The last FAILING_STREAK automatic sends all failed. */
    | "failing";

export interface AutoSendHealthFacts {
    sendCheck: SendCheck;
    /** INTERAKT_SENDER_TENANT_IDS lets the shop send at all. */
    sharedSenderAllowed: boolean;
    /** STOREFRONT_WA_CONFIRM_TENANT_IDS lets store orders get the instant confirmation. */
    storefrontConfirmAllowed: boolean;
    /** The shop's latest automatic sends, newest first. */
    recentOutcomes: readonly ("sent" | "failed")[];
}

/** Why the shop's automatic messages are not going out, or null when nothing says so. */
export function autoSendProblem(facts: AutoSendHealthFacts): AutoSendProblem | null {
    if (facts.sendCheck === "demo") return "demo";
    if (!facts.sharedSenderAllowed || !facts.storefrontConfirmAllowed || facts.sendCheck === "unknown_shop") return "not_set_up";
    if (facts.sendCheck === "paused") return "paused";
    if (facts.sendCheck === "wallet_empty") return "wallet_empty";
    if (facts.sendCheck === "trial_cap") return "trial_cap";
    if (failedInRow(facts.recentOutcomes) >= FAILING_STREAK) return "failing";
    return null;
}

/** How many of the newest sends failed before the first one that went out. */
export function failedInRow(outcomes: readonly ("sent" | "failed")[]): number {
    const firstSent = outcomes.indexOf("sent");
    return firstSent === -1 ? outcomes.length : firstSent;
}

export const autoSendStatusSchema = z.object({
    problem: z.enum(["demo", "not_set_up", "paused", "wallet_empty", "trial_cap", "failing"]).nullable(),
    /** The last automatic message that went out (ISO), or null. */
    lastSentAt: z.string().nullable(),
    failedInRow: z.number().int().min(0),
    /** Whether staff can send from the shop's number at all (the message window); the wallet can still refuse one send. */
    handSendOn: z.boolean(),
});

export type AutoSendStatus = z.infer<typeof autoSendStatusSchema>;

const statsEntrySchema = z.object({ sent: z.number().int().min(0), confirmed: z.number().int().min(0) });
const EMPTY = { sent: 0, confirmed: 0 };

/**
 * Last 30 days, per automatic message: how many went out and how many of those
 * orders were confirmed after it and before the next automatic message
 * (whatsapp_auto_send_stats).
 */
export const autoSendStatsSchema = z.object({
    confirmation: statsEntrySchema.catch(EMPTY),
    reminder: statsEntrySchema.catch(EMPTY),
    discount: statsEntrySchema.catch(EMPTY),
    delivery_failed: statsEntrySchema.catch(EMPTY),
});

export type AutoSendStats = z.infer<typeof autoSendStatsSchema>;
