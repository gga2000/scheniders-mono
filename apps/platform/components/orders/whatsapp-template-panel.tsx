"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { AlertTriangle, Bell, Bot, Check, Clock, Copy, Gift, Info, Loader2, MessageCircle, Phone, Send, Users, X } from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { fillMessageTemplate, usesOrderLink } from "@/lib/fill-message-template";
import { formatPhoneGrouped, validatePhoneDetailed } from "@/lib/order-utils";
import { isWhatsAppSlot } from "@/lib/whatsapp-contact";
import {
    bestMessage,
    buildWaView,
    collectOrderWhatsApp,
    CONFIRM_GRACE_MS,
    STEP_KEYS,
    type StepKey,
    type WaMessage,
} from "@/lib/orders/whatsapp-steps";
import { offeredPrice, orderMessageText } from "@/lib/whatsapp-message-text";
import type { MessageTemplate, Order } from "@/lib/supabase";
import { useRecordContact } from "@/hooks/use-record-contact";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useErrorText } from "@/hooks/use-error-text";
import { useOrderPageUrl } from "@/hooks/use-order-page-url";
import { useOrderWhatsApp } from "@/hooks/use-order-whatsapp";
import { useWaAutoSend } from "@/hooks/use-wa-auto-send";
import { useAutoSendStatus } from "@/hooks/use-auto-send-status";
import { STORE_CONTACT_MISSING, useWhatsAppMessage } from "@/hooks/use-whatsapp-message";
import { authedFetch } from "@/lib/authed-fetch";
import { useWaText } from "@/components/orders/card/whatsapp-steps-text";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { historyItemsOf, WhatsAppHistoryList } from "@/components/orders/card/whatsapp-steps-panel";
import { useWaPeople } from "@/components/orders/card/use-wa-people";
import { WhatsAppPreview } from "@/components/settings/custom-whatsapp/whatsapp-preview";

interface WhatsAppTemplatePanelProps {
    open: boolean;
    onClose: () => void;
    order?: Order | null;
    bulkOrders?: Order[];
    /** The shop's own saved texts (Settings): what "open the chat" pre-fills, when it has one for the message. */
    templates: MessageTemplate[];
    onContactSent?: (orderId: string, newCount: number) => void;
    onStatusUpdate?: (orderId: string, newStatus: Order["status"]) => void;
}

const ICONS: Record<StepKey, typeof MessageCircle> = { confirmation: MessageCircle, reminder: Bell, discount: Gift };
/** contact_count once each message went (the cron's own rule, cron/auto-follow-up). */
const SENT_BY_COUNT: Record<StepKey, number> = { confirmation: 1, reminder: 2, discount: 3 };
const DISCOUNT_STEPS = [5, 10, 15, 20];

/**
 * Send one of the three order messages from the shop's WhatsApp number, to one
 * order's customer or to several (Ali 12-07, round 5, design D «المسار»). On
 * top, the three messages as a path, like the order window's status path; in
 * the middle what happened and what the bot will do; then the message exactly
 * as the customer gets it; at the bottom one send button.
 */
export function WhatsAppTemplatePanel(props: WhatsAppTemplatePanelProps) {
    const { open, onClose, order, bulkOrders } = props;
    const targets = bulkOrders && bulkOrders.length > 0 ? bulkOrders : order ? [order] : [];
    const first = targets[0] ?? null;
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                hideCloseButton
                // Opening by mouse put the app's yellow focus ring on the first button; keyboard focus keeps a quiet ring.
                onOpenAutoFocus={(e) => e.preventDefault()}
                className="md:max-w-[560px] lg:max-w-[900px] [&>div:first-child]:p-0 md:[&>div:first-child]:p-0 [&_*:focus-visible]:outline-stone-400/60"
            >
                {first && <PanelBody key={`${first.id}:${targets.length}`} {...props} targets={targets} first={first} />}
            </DialogContent>
        </Dialog>
    );
}

type Done = { step: StepKey; count: number; phone: string; at: number };

function PanelBody({
    onClose,
    templates,
    onContactSent,
    onStatusUpdate,
    targets,
    first,
}: WhatsAppTemplatePanelProps & { targets: Order[]; first: Order }) {
    const { t } = useLanguage();
    const errorText = useErrorText();
    const dir = useTextDir();
    const people = useWaPeople(first);
    const text = useWaText(people);
    const queryClient = useQueryClient();
    const recordContact = useRecordContact();
    const isBulk = targets.length > 1;
    // The moment the window opened: every "at 3:12" and "due at 9:12" reads from it.
    const [now] = useState(() => Date.now());

    // What already went to this customer, and what the bot will still send.
    const auto = useWaAutoSend();
    const { data } = useOrderWhatsApp(first);
    const story = useMemo(() => {
        const { messages } = data ? collectOrderWhatsApp(data.rows, first) : { messages: [] };
        const sent = Object.fromEntries(STEP_KEYS.map((k) => [k, bestMessage(messages, k)])) as Record<StepKey, WaMessage | null>;
        const view = data && auto !== undefined ? buildWaView({ order: first, rows: data.rows, changes: data.changes, auto, now: new Date(now) }) : null;
        const due = Object.fromEntries(
            STEP_KEYS.map((k) => [k, view?.strip.mode === "running" ? (view.strip.steps.find((s) => s.key === k)?.dueAt ?? null) : null]),
        ) as Record<StepKey, string | null>;
        return { sent, due, view };
    }, [data, auto, first, now]);
    const history = !isBulk && story.view ? historyItemsOf(story.view) : [];

    // Several orders: who still needs each message, by the same count the bot goes by.
    const needs = (k: StepKey) => targets.filter((o) => (o.contact_count || 0) < SENT_BY_COUNT[k]);
    const suggested: StepKey = isBulk
        ? "confirmation"
        : (STEP_KEYS.find((k) => !story.sent[k] || story.sent[k]?.state === "failed") ?? "confirmation");
    const [picked, setPicked] = useState<StepKey | null>(null);
    const step = picked ?? suggested;
    const stepName = text.stepName(step);

    const secondaryValid = !isBulk && !!first.secondary_phone && validatePhoneDetailed(first.secondary_phone).isValid;
    const primaryValid = validatePhoneDetailed(first.phone).isValid;
    // Start on the number the customer asked to be reached on by WhatsApp, when the order says so.
    const askedSecond = isWhatsAppSlot(first, "secondary");
    const [toSecond, setToSecond] = useState((!primaryValid || askedSecond) && secondaryValid);
    const phone = toSecond && first.secondary_phone ? first.secondary_phone : first.phone;
    const overridePhone = !isBulk && phone !== first.phone ? phone : undefined;

    const [discountPercent, setDiscountPercent] = useState(auto?.discountPercent ?? 10);
    const [customPrice, setCustomPrice] = useState("");
    const [useCustomPrice, setUseCustomPrice] = useState(false);
    const custom = step === "discount" && useCustomPrice && customPrice ? Number(customPrice) : null;
    const discountedPrice = offeredPrice(first.price || 0, discountPercent, custom);

    // The message exactly as it goes out (Fermi's wording or the shop's own), this order's values in.
    const message = useWhatsAppMessage(first.id, step, overridePhone ? "second" : "first");
    const content = message.data
        ? orderMessageText(message.data, step === "discount" ? { price: first.price || 0, deliveryFee: first.delivery_fee, percent: discountPercent, customPrice: custom } : null)
        : "";
    const storeNumberMissing = message.error instanceof Error && message.error.message === STORE_CONTACT_MISSING;
    const { data: sendingStatus } = useAutoSendStatus();
    const sendingOff = sendingStatus?.handSendOn === false;

    const recipients = isBulk ? needs(step) : targets;
    const [copied, setCopied] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<Done | null>(null);

    const handleCopy = async () => {
        if (!content) return;
        await navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    // The shop's own saved text for this message, when it has one; else an empty chat.
    const saved = templates.find((tpl) => tpl.template_type === step) ?? null;
    const pageUrl = useOrderPageUrl();
    const handleOpenChat = async () => {
        const wording = saved ? saved.content_ar || saved.content : "";
        const orderLink = usesOrderLink(wording) ? await pageUrl(first.id) : "";
        if (orderLink === null) {
            toast.error(t("orders.pageLink.failed"));
            return;
        }
        const prefill = wording ? fillMessageTemplate(wording, first, { discountPercent, customPrice: custom, orderLink }) : "";
        openWhatsAppChat(phone, prefill, t);
        if (prefill) {
            onContactSent?.(first.id, (first.contact_count || 0) + 1);
            recordContact(first.id, step);
        }
        onClose();
    };

    /** Sends the approved message from the shop's number (Interakt), to one order or to each that still needs it. */
    const handleSend = async () => {
        setSending(true);
        setError(null);
        try {
            let successCount = 0;
            let lastError = "";
            // Orders left unsent because the store hit its hourly send limit.
            let notSentForLimit = 0;

            for (const [index, target] of recipients.entries()) {
                // The send endpoint requires a signed-in caller and re-reads the order under that caller's RLS.
                const res = await authedFetch("/api/webhooks/interakt/send", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        order: target,
                        templateType: step,
                        overridePhone: isBulk ? undefined : overridePhone,
                        discountPercent: step === "discount" ? discountPercent : undefined,
                        customPrice: custom ?? undefined,
                    }),
                });
                // 429: the hourly limit is reached and every later send would be refused too.
                if (res.status === 429) {
                    notSentForLimit = recipients.length - index;
                    break;
                }
                const result = await res.json();
                if (result.success) {
                    successCount++;
                    onContactSent?.(target.id, (target.contact_count || 0) + 1);
                    // The server decides: a message on a shipped or closed order leaves its status alone.
                    if (result.movedToContacted) onStatusUpdate?.(target.id, "contacted");
                } else {
                    lastError = result.error || t("orders.tpl.sendFailed");
                }
            }
            if (successCount > 0) void queryClient.invalidateQueries({ queryKey: ["order-whatsapp"] });

            const failed = recipients.length - successCount - notSentForLimit;
            if (notSentForLimit > 0) {
                const words = t("orders.tpl.limitReached", { ok: successCount, left: notSentForLimit });
                setError(words);
                toast.warning(t("orders.tpl.limitReachedTitle"), words);
            } else if (successCount === 0) {
                setError(errorText(lastError));
                toast.error(t("orders.tpl.sendErrorTitle"), lastError);
            } else {
                if (failed > 0) toast.warning(t("orders.tpl.bulkPartialTitle"), t("orders.tpl.bulkPartial", { ok: successCount, failed }));
                setDone({ step, count: successCount, phone, at: Date.now() });
            }
        } catch (err) {
            console.error("Fetch error sending template:", err);
            setError(`${t("orders.tpl.connectionError")}. ${t("orders.tpl.connectionErrorBody")}`);
            toast.error(t("orders.tpl.connectionError"), t("orders.tpl.connectionErrorBody"));
        } finally {
            setSending(false);
        }
    };

    const header = (
        <div className="flex items-start gap-3 px-[22px] pb-4 pt-1">
            <div className="min-w-0 flex-1">
                <DialogTitle className="flex items-center gap-2 truncate text-[21px] font-extrabold leading-tight text-foreground">
                    {isBulk ? (
                        <>
                            <Users className="h-5 w-5 shrink-0" />
                            {t("orders.tpl.bulkTitle", { count: targets.length })}
                        </>
                    ) : (
                        <>
                            <span className="truncate">{first.customer_name}</span>
                            {first.order_id && <bdi className="shrink-0 text-[14px] font-semibold tabular-nums text-muted-foreground">#{first.order_id}</bdi>}
                        </>
                    )}
                </DialogTitle>
                <DialogDescription className="mt-1 flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted-foreground">
                    {isBulk ? (
                        t("orders.tpl.bulkHint")
                    ) : (
                        <>
                            <bdi dir="ltr" className="tabular-nums">{formatPhoneGrouped(first.phone) || first.phone}</bdi>
                            {first.city && <span>· {first.city}</span>}
                            <span className="tabular-nums">· {formatIQD(first.price || 0)}</span>
                        </>
                    )}
                </DialogDescription>
            </div>
            <button
                type="button"
                onClick={onClose}
                aria-label={t("orders.wa.panel.close")}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-black/[0.045] text-stone-600 transition-colors hover:text-foreground dark:bg-white/[0.06] dark:text-stone-300"
            >
                <X className="h-[18px] w-[18px]" />
            </button>
        </div>
    );

    const storeName = message.data?.values.store_name ?? "";
    /** The customer's phone with the message as it arrives: beside the controls on wide screens, under them when narrow.
     *  Wide: capped at the window's room under the header (90vh, less the ~90 px name row), so a long message scrolls
     *  inside the phone and never pushes the send button out of the window. */
    const customerPhone = (
        <section
            aria-label={isBulk ? t("orders.tpl.previewFirst") : t("orders.tpl.previewLabel")}
            className="flex flex-col gap-1.5 px-[22px] pb-4 pt-3 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:max-h-[calc(90vh-92px)] lg:min-h-0 lg:gap-0 lg:border-s lg:border-t lg:border-(--card-border) lg:bg-[#efeae2] lg:p-0 lg:dark:bg-[#0b141a]"
        >
            <span className="px-0.5 text-[12.5px] font-bold text-muted-foreground lg:hidden">
                {isBulk ? t("orders.tpl.previewFirst") : t("orders.tpl.previewLabel")}
            </span>
            <div className="hidden items-center gap-2.5 border-b border-black/[0.06] bg-[#f0f2f5] px-3.5 py-2.5 lg:flex dark:border-white/[0.06] dark:bg-[#202c33]">
                <span aria-hidden="true" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-foreground text-[15px] font-extrabold text-(--card-bg)">
                    {storeName.trim().charAt(0) || <WhatsAppGlyph className="h-4 w-4" />}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-[14.5px] font-extrabold text-[#111b21] dark:text-[#e9edef]">{storeName || "\u00a0"}</span>
                    <span className="truncate text-[12px] text-[#667781] dark:text-[#8696a0]">
                        {isBulk ? t("orders.tpl.previewFirst") : t("orders.tpl.previewLabel")}
                    </span>
                </span>
            </div>
            <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:p-3.5">
                {storeNumberMissing ? (
                    <Note tone="warn" icon={AlertTriangle}>
                        {t("orders.tpl.storeNumberMissing")}
                    </Note>
                ) : message.isError ? (
                    <Note tone="plain" icon={Info}>
                        {t("orders.tpl.previewError")}
                    </Note>
                ) : content ? (
                    <div data-testid="wa-preview" className="max-h-[340px] overflow-y-auto overscroll-contain rounded-2xl lg:max-h-none lg:overflow-visible lg:rounded-none">
                        <WhatsAppPreview purpose={step} text={content} phoneWidth className="lg:rounded-none lg:bg-transparent lg:p-0 lg:dark:bg-transparent" />
                    </div>
                ) : (
                    <div className="h-[220px] animate-pulse rounded-2xl bg-[#efeae2] lg:h-[420px] lg:w-[300px] lg:bg-black/[0.04] dark:bg-white/5" />
                )}
            </div>
        </section>
    );

    /** One stop on the path: what happened to that message, or when it goes. */
    const tileOf = (k: StepKey): { tone: "done" | "fail" | "later"; sub: string } => {
        if (isBulk) {
            const n = needs(k).length;
            return { tone: n === 0 ? "done" : "later", sub: n === 0 ? t("orders.tpl.tile.allReached") : t("orders.tpl.tile.need", { count: n }) };
        }
        const m = story.sent[k];
        if (m) {
            if (m.via === "phone") return { tone: "done", sub: t("orders.tpl.tile.phone") };
            if (m.state === "failed") return { tone: "fail", sub: t("orders.wa.state.failed") };
            const at = m.state === "read" ? (m.readAt ?? m.at) : m.state === "delivered" ? (m.deliveredAt ?? m.at) : m.at;
            return { tone: "done", sub: `${t(`orders.wa.state.${m.state}`)} ${text.when(at, now)}` };
        }
        const due = story.due[k];
        if (due) return { tone: "later", sub: t("orders.tpl.tile.auto", { time: text.whenNext(due, now) }) };
        return { tone: "later", sub: k === suggested ? t("orders.tpl.tile.next") : t("orders.tpl.tile.notSent") };
    };

    if (done) {
        const upcoming = isBulk ? null : nextAfter(done.step, story.due);
        return (
            <div dir={dir} className="flex flex-col">
                {header}
                <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr_auto]">
                    <div className="lg:col-start-1 lg:row-start-1">
                        <Path step={null} tileOf={tileOf} />
                    </div>
                    <div role="status" className="flex flex-col items-center justify-center gap-2.5 px-[22px] pb-6 pt-8 text-center lg:col-start-1 lg:row-start-2">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400">
                            <Check className="h-8 w-8" strokeWidth={2.6} />
                        </span>
                        <span className="text-[24px] font-extrabold text-foreground">
                            {isBulk ? t("orders.tpl.done.bulk", { step: text.stepName(done.step), count: done.count }) : t("orders.tpl.done.title", { step: text.stepName(done.step) })}
                        </span>
                        {!isBulk && (
                            <span className="text-[14.5px] text-muted-foreground">
                                {t("orders.tpl.done.to", { time: text.when(new Date(done.at).toISOString(), done.at) })}{" "}
                                <bdi dir="ltr" className="tabular-nums">{formatPhoneGrouped(done.phone) || done.phone}</bdi>
                            </span>
                        )}
                        {upcoming && (
                            <Note tone="bot" icon={Bot} className="mt-2 w-full text-start">
                                {t("orders.tpl.done.next", { step: text.stepName(upcoming.step), time: text.whenNext(upcoming.at, now) })}
                            </Note>
                        )}
                    </div>
                    {/* What went out stays in view beside it on wide screens. */}
                    <div className="hidden lg:contents">{customerPhone}</div>
                    <div className="flex border-t border-(--card-border) px-[22px] pb-0.5 pt-3.5 lg:col-start-1 lg:row-start-3 lg:border-t-0">
                        <button type="button" onClick={onClose} className="h-12 flex-1 rounded-full bg-foreground text-[15px] font-extrabold text-(--card-bg) transition-opacity hover:opacity-90 dark:bg-primary dark:text-primary-foreground">
                            {t("orders.tpl.done.ok")}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const skipped = isBulk ? targets.length - recipients.length : 0;
    const blocked = sendingOff || storeNumberMissing;
    // Wide screens: the controls on one side and the customer's phone beside them, the whole
    // message in view (Ali 12-07, round 6 «H»). Narrow: one column, the phone under the notes.
    return (
        <div dir={dir} className="flex flex-col">
            {header}
            <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr_auto]">
                <div className="lg:col-start-1 lg:row-start-1">
                    <Path step={step} tileOf={tileOf} onPick={setPicked} />
                </div>

                <div className="flex flex-col gap-3 px-[22px] pt-3.5 empty:hidden lg:col-start-1 lg:row-start-2 lg:pb-2">
                    {!isBulk && <BotLine step={step} order={first} sent={story.sent} due={story.due} auto={!!auto?.enabled} text={text} now={now} />}
                    {isBulk && <BulkNames targets={targets} />}
                    {isBulk && skipped > 0 && (
                        <Note tone="good" icon={Info}>
                            {t("orders.tpl.bulk.skip", { count: skipped, step: stepName })}
                        </Note>
                    )}
                    {sendingOff && (
                        <Note tone="warn" icon={AlertTriangle}>
                            {t("orders.tpl.sendingOff")}
                        </Note>
                    )}
                    {step === "discount" && (
                        <DiscountBox
                            percent={discountPercent}
                            onPercent={setDiscountPercent}
                            custom={useCustomPrice}
                            onCustom={(next) => {
                                setUseCustomPrice(next);
                                if (next) setCustomPrice(String(discountedPrice));
                            }}
                            customPrice={customPrice}
                            onCustomPrice={setCustomPrice}
                            price={isBulk ? null : first.price || 0}
                            discounted={discountedPrice}
                        />
                    )}
                    {error && (
                        <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
                            {error}
                        </div>
                    )}
                    {/* What already passed with this customer, his own words included, and what the bot sends next
                        (Ali 12-07: fill the space beside the phone). The same list as the card's WhatsApp box. */}
                    {story.view && history.length > 0 && (
                        <section aria-label={t("orders.tpl.history")} className="flex flex-col gap-2.5 pt-1">
                            <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-muted-foreground">
                                <Clock className="h-3.5 w-3.5" />
                                {t("orders.tpl.history")}
                            </span>
                            <WhatsAppHistoryList
                                items={history}
                                view={story.view}
                                auto={auto ?? null}
                                text={text}
                                now={now}
                                className="max-h-[300px] overflow-y-auto overscroll-contain"
                            />
                        </section>
                    )}
                </div>

                {customerPhone}

                <div className="flex flex-col gap-3 border-t border-(--card-border) px-[22px] pb-0.5 pt-3.5 lg:col-start-1 lg:row-start-3 lg:border-t-0">
                    {secondaryValid && first.secondary_phone && (
                        <div className="flex flex-col gap-2">
                            <span id="wa-number-label" className="text-[12.5px] font-bold text-muted-foreground">
                                {t("orders.tpl.pickNumber")}
                            </span>
                            <div role="radiogroup" aria-labelledby="wa-number-label" className="flex gap-2.5">
                                <NumberCard
                                    on={!toSecond}
                                    disabled={!primaryValid}
                                    label={t("orders.tpl.firstNumber")}
                                    phone={first.phone}
                                    asked={isWhatsAppSlot(first, "primary")}
                                    onPick={() => setToSecond(false)}
                                />
                                <NumberCard
                                    on={toSecond}
                                    label={t("orders.tpl.secondNumber")}
                                    phone={first.secondary_phone}
                                    asked={askedSecond}
                                    onPick={() => setToSecond(true)}
                                />
                            </div>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSend}
                            disabled={sending || blocked || recipients.length === 0}
                            data-testid="wa-send"
                            className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2.5 rounded-full bg-foreground px-5 text-[15px] font-extrabold text-(--card-bg) transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-primary dark:text-primary-foreground"
                        >
                            {sending ? <Loader2 className="h-[17px] w-[17px] animate-spin" /> : <Send className="h-[17px] w-[17px]" />}
                            <span className="truncate">
                                {isBulk
                                    ? t("orders.tpl.sendStepToN", { step: stepName, count: recipients.length })
                                    : step === "discount"
                                      ? t("orders.tpl.send.discountPct", { pct: useCustomPrice ? formatIQD(discountedPrice) : `${discountPercent}%` })
                                      : t(`orders.tpl.send.${step}`)}
                            </span>
                        </button>
                        {!isBulk && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => void handleOpenChat()}
                                    className="flex h-12 shrink-0 items-center gap-2 rounded-full border border-(--card-border) bg-(--card-bg) px-4 text-[14px] font-bold text-foreground transition-colors hover:bg-black/[0.03] dark:hover:bg-white/5"
                                >
                                    <WhatsAppGlyph className="h-4 w-4 text-[#008069] dark:text-[#25d366]" />
                                    {t("orders.tpl.openChat")}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    disabled={!content}
                                    title={copied ? t("orders.tpl.copied") : t("orders.tpl.copyMessage")}
                                    aria-label={copied ? t("orders.tpl.copied") : t("orders.tpl.copyMessage")}
                                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-(--card-border) bg-(--card-bg) text-foreground transition-colors hover:bg-black/[0.03] disabled:opacity-40 dark:hover:bg-white/5"
                                >
                                    {copied ? <Check className="h-[18px] w-[18px] text-green-600" /> : <Copy className="h-[18px] w-[18px]" />}
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

/** The step the bot sends after this one, when it still will. */
function nextAfter(step: StepKey, due: Record<StepKey, string | null>): { step: StepKey; at: string } | null {
    const later = STEP_KEYS.slice(STEP_KEYS.indexOf(step) + 1).find((k) => due[k]);
    return later ? { step: later, at: due[later] as string } : null;
}

/** The three messages as a path, like the order window's status path. */
function Path({
    step,
    tileOf,
    onPick,
}: {
    step: StepKey | null;
    tileOf: (k: StepKey) => { tone: "done" | "fail" | "later"; sub: string };
    onPick?: (k: StepKey) => void;
}) {
    const { t } = useLanguage();
    return (
        <div className="flex flex-col gap-2 border-y border-(--card-border) bg-[#f7f5f0] px-[22px] py-3 dark:bg-white/[0.03]">
            <span className="text-[12.5px] font-bold text-muted-foreground">{t("orders.tpl.path")}</span>
            <div role="radiogroup" aria-label={t("orders.tpl.path")} className="flex items-center gap-1.5">
                {STEP_KEYS.map((k, i) => {
                    const tile = tileOf(k);
                    const on = step === k;
                    const Icon = tile.tone === "done" && !on ? Check : tile.tone === "fail" && !on ? AlertTriangle : ICONS[k];
                    return (
                        <div key={k} className="flex min-w-0 flex-1 items-center gap-1.5">
                            {i > 0 && <span aria-hidden="true" className="h-0.5 w-3 shrink-0 rounded-full bg-[#d6d0c4] dark:bg-white/15" />}
                            <button
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={!onPick}
                                onClick={() => onPick?.(k)}
                                data-step={k}
                                className={cn(
                                    "flex min-w-0 flex-1 flex-col items-start gap-px rounded-[14px] border px-[11px] py-[7px] text-start transition-colors disabled:cursor-default",
                                    on
                                        ? "border-foreground bg-foreground text-(--card-bg) shadow-[0_6px_14px_-6px_rgba(0,0,0,0.45)]"
                                        : tile.tone === "done"
                                          ? "border-green-200 bg-green-50 text-green-800 hover:border-green-300 dark:border-green-500/25 dark:bg-green-500/10 dark:text-green-300"
                                          : tile.tone === "fail"
                                            ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300"
                                            : "border-dashed border-[#cfc8ba] bg-(--card-bg) text-foreground hover:border-stone-400 dark:border-white/20",
                                )}
                            >
                                <span className="flex items-center gap-1.5 text-[14.5px] font-extrabold">
                                    <Icon className="h-[15px] w-[15px] shrink-0" strokeWidth={tile.tone === "done" && !on ? 2.6 : 2} />
                                    {t(`orders.wa.title.${k}`)}
                                </span>
                                <span
                                    className={cn(
                                        "w-full truncate text-[12px] font-semibold",
                                        on ? "text-stone-300 dark:text-inherit dark:opacity-75" : tile.tone === "done" ? "text-green-700 dark:text-green-400" : tile.tone === "fail" ? "text-amber-700" : "text-muted-foreground",
                                    )}
                                >
                                    {tile.sub}
                                </span>
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

type WaTextApi = ReturnType<typeof useWaText>;

/** When the bot will send this message by itself, so it is not sent twice. */
function BotLine({
    step,
    order,
    sent,
    due,
    auto,
    text,
    now,
}: {
    step: StepKey;
    order: Order;
    sent: Record<StepKey, WaMessage | null>;
    due: Record<StepKey, string | null>;
    auto: boolean;
    text: WaTextApi;
    now: number;
}) {
    if (!auto || sent[step]) return null;
    const at = due[step];
    if (at) {
        return (
            <Note tone="bot" icon={Bot}>
                {text.t("orders.tpl.bot.due", { step: text.stepName(step), time: text.whenNext(at, now) })}
            </Note>
        );
    }
    // A store order's own confirmation goes within minutes of the order (the storefront webhook).
    const fresh = order.source === "storefront" && now - new Date(order.created_at).getTime() < CONFIRM_GRACE_MS;
    if (step === "confirmation" && fresh && order.status === "new") {
        return (
            <Note tone="bot" icon={Bot}>
                {text.t("orders.tpl.bot.coming")}
            </Note>
        );
    }
    return null;
}

function BulkNames({ targets }: { targets: Order[] }) {
    const { t } = useLanguage();
    const shown = targets.slice(0, 5);
    const more = targets.length - shown.length;
    return (
        <div className="flex flex-wrap gap-1.5">
            {shown.map((o) => (
                <span key={o.id} className="max-w-[160px] truncate rounded-full bg-(--card-bg) px-[11px] py-1 text-[13.5px] font-bold text-foreground shadow-[0_0_0_1px_var(--card-border)]">
                    {o.customer_name || t("orders.tpl.noName")}
                </span>
            ))}
            {more > 0 && (
                <span className="rounded-full bg-(--card-bg) px-[11px] py-1 text-[13.5px] font-bold tabular-nums text-muted-foreground shadow-[0_0_0_1px_var(--card-border)]">+{more}</span>
            )}
        </div>
    );
}

function Note({
    tone,
    icon: Icon,
    className,
    children,
}: {
    tone: "plain" | "bot" | "good" | "warn";
    icon: typeof Info;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                "flex items-start gap-2 text-[13.5px] font-semibold leading-relaxed",
                tone === "plain" && "text-muted-foreground",
                tone === "bot" && "rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200",
                tone === "good" && "rounded-xl bg-green-50 px-3 py-2 text-green-800 dark:bg-green-500/10 dark:text-green-300",
                tone === "warn" && "rounded-xl bg-amber-50 px-3 py-2 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
                className,
            )}
        >
            <Icon className="mt-[3px] h-4 w-4 shrink-0" />
            <span className="min-w-0">{children}</span>
        </div>
    );
}

/** One of the order's two numbers, as a card: the number large, and a WhatsApp mark on the one the customer asked for. */
function NumberCard({
    on,
    disabled,
    label,
    phone,
    asked,
    onPick,
}: {
    on: boolean;
    disabled?: boolean;
    label: string;
    phone: string;
    asked: boolean;
    onPick: () => void;
}) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={onPick}
            className={cn(
                "relative flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-(--card-bg) px-3.5 py-3 text-start transition-shadow disabled:cursor-not-allowed disabled:opacity-40",
                on ? "shadow-[0_0_0_2px_var(--foreground)]" : "shadow-[0_0_0_1px_var(--card-border)] hover:shadow-[0_0_0_1px_#a8a29e]",
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    "absolute end-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full",
                    on ? "bg-foreground text-(--card-bg)" : "shadow-[inset_0_0_0_1.5px_#d6d0c4] dark:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.2)]",
                )}
            >
                {on && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span
                aria-hidden="true"
                className={cn(
                    "flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl",
                    asked ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" : "bg-[#f6f4ef] text-stone-600 dark:bg-white/[0.06] dark:text-stone-300",
                )}
            >
                <Phone className="h-[17px] w-[17px]" />
            </span>
            <span className="flex min-w-0 flex-col gap-px pe-6">
                <span className="text-[12.5px] font-bold text-muted-foreground">{label}</span>
                <bdi dir="ltr" className="truncate text-[16.5px] font-bold tabular-nums text-foreground">
                    {formatPhoneGrouped(phone) || phone}
                </bdi>
                {asked && (
                    <span className="flex items-center gap-1.5 text-[12px] font-bold text-green-700 dark:text-green-400">
                        <WhatsAppGlyph className="h-3 w-3" />
                        {t("orders.tpl.waAsked")}
                    </span>
                )}
            </span>
        </button>
    );
}

function DiscountBox({
    percent,
    onPercent,
    custom,
    onCustom,
    customPrice,
    onCustomPrice,
    price,
    discounted,
}: {
    percent: number;
    onPercent: (n: number) => void;
    custom: boolean;
    onCustom: (on: boolean) => void;
    customPrice: string;
    onCustomPrice: (v: string) => void;
    price: number | null;
    discounted: number;
}) {
    const { t } = useLanguage();
    const chip = (on: boolean) =>
        cn(
            "h-8 rounded-full px-3.5 text-[13.5px] font-bold tabular-nums transition-colors",
            on ? "bg-foreground text-(--card-bg)" : "bg-(--card-bg) text-foreground shadow-[0_0_0_1px_var(--card-border)] hover:shadow-[0_0_0_1px_#a8a29e]",
        );
    return (
        <div className="flex flex-col gap-2.5 rounded-2xl bg-[#f6f4ef] px-3.5 py-3 dark:bg-white/[0.04]">
            <div className="flex flex-wrap items-center gap-1.5">
                <span className="me-1 text-[13px] font-bold text-muted-foreground">{t("orders.tpl.howMuch")}</span>
                {DISCOUNT_STEPS.map((n) => (
                    <button key={n} type="button" onClick={() => { onCustom(false); onPercent(n); }} className={chip(!custom && percent === n)}>
                        {n}%
                    </button>
                ))}
                <button type="button" onClick={() => onCustom(!custom)} className={chip(custom)}>
                    {t("orders.tpl.customPrice")}
                </button>
            </div>
            {custom && (
                <div className="flex items-center gap-2">
                    <input
                        type="number"
                        inputMode="numeric"
                        value={customPrice}
                        onChange={(e) => onCustomPrice(e.target.value)}
                        placeholder={t("orders.tpl.pricePlaceholder")}
                        aria-label={t("orders.tpl.customPrice")}
                        dir="ltr"
                        className="h-9 min-w-0 flex-1 rounded-[10px] border border-(--card-border) bg-(--card-bg) px-3 text-[14px] font-bold tabular-nums text-foreground outline-none focus:border-foreground"
                    />
                    <span className="text-[13px] font-bold text-muted-foreground">{t("common.iqd")}</span>
                </div>
            )}
            {price !== null && (
                <div className="flex flex-wrap items-baseline gap-2 text-[13.5px] text-muted-foreground">
                    <span>{t("orders.tpl.newPrice")}</span>
                    <span className="text-[19px] font-extrabold tabular-nums text-foreground">{formatIQD(discounted)}</span>
                    <span className="tabular-nums line-through">{formatIQD(price)}</span>
                    {price > discounted && (
                        <span className="ms-auto font-bold text-amber-700 dark:text-amber-400">{t("orders.tpl.cut", { amount: formatIQD(price - discounted) })}</span>
                    )}
                </div>
            )}
        </div>
    );
}
