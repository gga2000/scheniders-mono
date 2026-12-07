"use client";

import { useMemo } from "react";
import { useLanguage } from "@/hooks/use-language";
import { formatShortDate, formatTime } from "@/lib/order-format-utils";
import {
    baghdadDayOffset,
    type StepKey,
    type WaCaption,
    type WaFailure,
    type WaLine,
    type WaMessage,
    type WaSender,
} from "@/lib/orders/whatsapp-steps";

export interface WaPerson {
    name: string | null;
    avatar: string | null;
}

/** Who a sender is, by name and face; null for the automatic sender. */
export interface WaPeople {
    of(sender: WaSender): WaPerson | null;
}

export type WaLead = "bot" | "person" | "call" | "text" | "due" | "warn";

/** Every sentence the strip and its message list say, in the reader's language. */
export function useWaText(people: WaPeople) {
    const { t, language } = useLanguage();
    return useMemo(() => {
        const when = (iso: string, now: number): string => {
            const at = new Date(iso);
            const time = formatTime(at, language);
            const offset = baghdadDayOffset(at, new Date(now));
            if (offset === 0) return time;
            if (offset === 1) return t("orders.wa.when.tomorrow", { time });
            if (offset === -1) return t("orders.wa.when.yesterday", { time });
            return t("orders.wa.when.date", { date: formatShortDate(at), time });
        };
        /** A coming send: "now" once its time has come. */
        const whenNext = (iso: string, now: number) => (new Date(iso).getTime() <= now ? t("orders.wa.when.now") : when(iso, now));
        const stepName = (key: StepKey) => t(`orders.wa.title.${key}`);
        const title = (purpose: WaMessage["purpose"]) => t(`orders.wa.title.${purpose}`, t("orders.wa.title.other"));
        const failure = (f: WaFailure | null) => t(`orders.wa.fail.${f ?? "send_error"}`);
        const senderName = (sender: WaSender) => (sender.kind === "bot" ? t("orders.wa.bot") : people.of(sender)?.name || t("orders.wa.someone"));

        return {
            t,
            people,
            when,
            whenNext,
            stepName,
            title,
            failure,
            senderName,
            stepLabel: (key: StepKey, discountPercent: number | null) =>
                key === "discount" && discountPercent ? t("orders.wa.step.discountPct", { pct: discountPercent }) : t(`orders.wa.step.${key}`),

            caption(c: WaCaption, now: number): { line: string; tone: "calm" | "warn"; lead: WaLead; sender: WaSender | null } {
                switch (c.kind) {
                    case "text":
                        return { line: t("orders.wa.cap.text"), tone: "warn", lead: "text", sender: null };
                    case "failed":
                        return { line: t("orders.wa.cap.failed", { step: stepName(c.step), reason: failure(c.failure) }), tone: "warn", lead: "warn", sender: null };
                    case "due":
                        return { line: t("orders.wa.cap.due", { step: stepName(c.step) }), tone: "warn", lead: "due", sender: null };
                    case "call":
                        return { line: t("orders.wa.cap.call"), tone: "warn", lead: "call", sender: null };
                    case "not_delivered":
                        return { line: t("orders.wa.cap.notDelivered", { time: when(c.at, now) }), tone: "calm", lead: "bot", sender: null };
                    case "by_person":
                        return { line: t("orders.wa.cap.byPerson", { step: stepName(c.step), name: senderName(c.sender), time: when(c.at, now) }), tone: "calm", lead: "person", sender: c.sender };
                    case "arrived":
                        return {
                            line: c.next
                                ? t("orders.wa.cap.arrivedNext", { step: stepName(c.step), next: stepName(c.next.step), when: whenNext(c.next.at, now) })
                                : t("orders.wa.cap.arrived", { step: stepName(c.step) }),
                            tone: "calm",
                            lead: "bot",
                            sender: null,
                        };
                    case "other": {
                        const m = c.message;
                        if (m.purpose === "chat") {
                            return { line: t("orders.wa.cap.chat", { name: senderName(m.sender), time: when(m.at, now) }), tone: "calm", lead: "person", sender: m.sender };
                        }
                        return {
                            line: t("orders.wa.cap.other", { title: title(m.purpose), time: when(m.at, now) }),
                            tone: m.state === "failed" ? "warn" : "calm",
                            lead: m.sender.kind === "bot" ? "bot" : "person",
                            sender: m.sender.kind === "bot" ? null : m.sender,
                        };
                    }
                }
            },

            /** The finished order's line: what happened (head) and when, or why it failed (tail). The strip joins them; the box shows head big and tail under it. */
            line(l: WaLine, now: number): { head: string; tail: string; tone: "ok" | "no" | "info" | "warn" } {
                switch (l.kind) {
                    case "answered": {
                        const ok = l.action === "confirmed";
                        const tone = ok ? "ok" : "no";
                        const tail = when(l.at, now);
                        if (l.by === "person") return { head: t(ok ? "orders.wa.done.confirmedBy" : "orders.wa.done.cancelledBy", { name: l.name }), tail, tone };
                        if (l.by === "system") return { head: t(ok ? "orders.wa.done.confirmedAuto" : "orders.wa.done.cancelledAuto"), tail, tone };
                        if (l.after) return { head: t(ok ? "orders.wa.done.confirmedAfter" : "orders.wa.done.cancelledAfter", { step: stepName(l.after) }), tail, tone };
                        return { head: t(ok ? "orders.wa.done.confirmedWa" : "orders.wa.done.cancelledWa"), tail, tone };
                    }
                    case "message": {
                        const m = l.message;
                        if (m.state === "failed") return { head: t("orders.wa.done.failed", { title: title(m.purpose) }), tail: failure(m.failure), tone: "warn" };
                        const arrived = m.state === "delivered" || m.state === "read";
                        return { head: t(arrived ? "orders.wa.done.arrived" : "orders.wa.done.sent", { title: title(m.purpose) }), tail: when(m.at, now), tone: "info" };
                    }
                    case "reply":
                        return l.reply.text
                            ? { head: t("orders.wa.done.text"), tail: when(l.reply.at, now), tone: "info" }
                            : { head: t("orders.wa.done.pressed", { button: l.reply.button ?? "" }), tail: when(l.reply.at, now), tone: "info" };
                }
            },
        };
    }, [t, language, people]);
}
