"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Equal, MessageCircle, Minus, ShieldCheck, UserRound, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import {
    addPartPayment,
    changeInNotes,
    finishPayment,
    IQD_NOTES,
    leftToPay,
    paidSoFar,
    PAY_METHODS,
    parseDinars,
    type PayMethod,
    type PaymentLine,
} from "@/lib/till/cart";
import { formatIqdNumber } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { INK_BUTTON, NOTE_TILES } from "./till-colors";
import type { PayShown } from "@/lib/till/customer-display";
import { approvalClock, approvalTone, type Ticket } from "./till-ticket";

interface Props {
    ticket: Ticket;
    total: number;
    pending: boolean;
    print: boolean;
    onPrint: (v: boolean) => void;
    hasPhone: boolean;
    /** The shop's FIB / ZainCash QR images, if the owner added them. */
    payQr: Partial<Record<PayMethod, string>>;
    /** Mirrors what the customer should see (method, amount due, change) on the customer screen. */
    onShown: (shown: PayShown) => void;
    /** Why the last Complete press did not save; stays on screen until the next try. */
    failed: string | null;
    /** Parts paid so far live on the ticket, so they survive going back to the cart or a lock. */
    onParts: (payments: PaymentLine[]) => void;
    onBack: () => void;
    onComplete: (payments: PaymentLine[], change: number) => void;
}

const KEY_NOTES = IQD_NOTES;

/** Taking the money: method, note keys, change as the hero, split when asked. */
export function TillPayView({ ticket, total, pending, print, onPrint, hasPhone, payQr, onShown, failed, onParts, onBack, onComplete }: Props) {
    const { t } = useLanguage();
    // null after a part payment: the cashier picks how the rest is paid (Ali, split option B), nothing is guessed.
    const parts = ticket.payments;
    const setParts = onParts;
    // Coming back with parts already paid, the cashier picks again how the rest is paid.
    const [chosen, setMethod] = useState<PayMethod | null>(() => (parts.length > 0 ? null : "cash"));
    const picking = chosen === null && leftToPay(total, ticket.payments) > 0;
    const method: PayMethod = chosen ?? "cash";
    // The method of the part just taken; the other methods glow as the likely next pick.
    const [lastPart, setLastPart] = useState<PayMethod | null>(() => parts.at(-1)?.method ?? null);
    // Notes tapped so far, by note value.
    const [notes, setNotes] = useState<Record<number, number>>({});
    const [typed, setTyped] = useState<string | null>(null);
    // FIB and ZainCash: the cashier confirms the payment notice came in before the sale can close.
    const [noticeIn, setNoticeIn] = useState(false);

    const rest = leftToPay(total, parts);
    const fromNotes = Object.entries(notes).reduce((s, [note, n]) => s + Number(note) * n, 0);
    const given = typed !== null ? parseDinars(typed) : fromNotes;
    // Lines taken out of the cart after a part was paid can leave more paid than the sale is worth.
    const overPaid = paidSoFar(parts) > total;
    // "Part only" with no amount typed yet: nothing is due by this method until the cashier types it.
    const partEmpty = method !== "cash" && typed !== null && parseDinars(typed) <= 0;
    // A typed part below the rest can only be split off; finishing the sale is not possible with it.
    const partial = method !== "cash" && typed !== null && parseDinars(typed) > 0 && parseDinars(typed) < rest;
    const result = finishPayment(total, parts, method, given);
    // Same "saved" figure the customer screen and the receipt show: price cuts plus the discount.
    const saved = ticket.discount + ticket.cart.reduce((s, l) => s + Math.max(0, l.list_price - l.price) * l.quantity, 0);
    const change = result.ok ? result.change : 0;
    const name = ticket.customerName.trim();
    // The manager's OK keeps counting down while the money is taken, so the cashier sees it before it runs out.
    const approval = ticket.approval;
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!approval) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [approval]);

    const clear = () => {
        setNotes({});
        setTyped(null);
        setNoticeIn(false);
    };
    // Every non-cash method has its tick (FIB/ZainCash notice, card machine slip), and none closes before it is ticked.
    const needsNotice = method !== "cash";
    const tapNote = (note: number) => {
        setTyped(null);
        setNotes((n) => ({ ...n, [note]: (n[note] ?? 0) + 1 }));
    };
    const untapNote = (note: number) =>
        setNotes((n) => {
            const next = { ...n, [note]: (n[note] ?? 0) - 1 };
            if (next[note] <= 0) delete next[note];
            return next;
        });

    // Cash short of the rest, or a typed card amount below it, becomes a part payment.
    const partAmount = method === "cash" ? given : typed !== null ? parseDinars(typed) : 0;
    const canSplit = partAmount > 0 && partAmount < rest;

    const due = method === "cash" ? rest : typed !== null && parseDinars(typed) > 0 ? Math.min(rest, parseDinars(typed)) : rest;
    useEffect(() => {
        // While the cashier picks, the customer sees what is left with no method named.
        onShown({ method, due, given: method === "cash" && !picking ? given : 0, change });
    }, [onShown, method, picking, due, given, change]);

    const complete = () => {
        if (result.ok && !picking && !overPaid && !partEmpty) onComplete(result.payments, result.change);
    };

    return (
        <div className="flex min-h-0 flex-1">
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6">
                <div>
                    {approval && (
                        <span className={cn("mb-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition-colors", approvalTone(approval.expiresAt - now))}>
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span dir="auto">
                                {t("till.manager.allowedFor", { name: approval.managerName, amount: formatIqdNumber(approval.maxOff) })}{" "}
                                <span className="whitespace-nowrap font-bold tabular-nums">· {approvalClock(approval.expiresAt - now)}</span>
                            </span>
                        </span>
                    )}
                    <p className="text-left text-sm font-semibold text-muted" dir="auto">{name ? t("till.pay.whoPays", { name }) : t("till.pay.toPay")}</p>
                    <p className="text-5xl font-bold tabular-nums tracking-tight text-foreground">
                        {formatIqdNumber(rest)} <span className="text-xl font-semibold text-muted">{t("till.iqd")}</span>
                    </p>
                    {parts.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                            {parts.map((p, i) => (
                                <span key={i} className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--card-border)]/50 pl-4 pr-1 text-base font-semibold text-foreground">
                                    {t(`till.pay.method.${p.method}`)} {formatIqdNumber(p.amount)}
                                    <button
                                        type="button"
                                        onClick={() => setParts(parts.filter((_, j) => j !== i))}
                                        aria-label={t("till.pay.removePart")}
                                        className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--card-bg)] ring-1 ring-stone-400 hover:bg-[var(--card-border)] dark:ring-white/25"
                                    >
                                        <X className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </span>
                            ))}
                            <span className="inline-flex h-12 items-center text-sm text-muted"><bdi>{t("till.pay.ofTotal", { total: formatIqdNumber(total) })}</bdi></span>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t("till.pay.howPaid")}>
                    {PAY_METHODS.map((m) => (
                        <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={chosen === m}
                            onClick={() => {
                                setMethod(m);
                                clear();
                            }}
                            className={cn(
                                "h-14 rounded-2xl border text-base font-semibold",
                                chosen === m
                                    ? `border-transparent ${INK_BUTTON}`
                                    : picking && m !== lastPart
                                      ? "border-[var(--ink)] bg-[#FDFFC2] text-foreground ring-4 ring-[#E5243B]/60 dark:border-(--primary) dark:bg-(--primary)/15 dark:ring-(--primary)/40"
                                      : "border-stone-400 dark:border-white/25 bg-[var(--card-bg)] text-foreground",
                            )}
                        >
                            {t(`till.pay.method.${m}`)}
                        </button>
                    ))}
                </div>

                {overPaid ? (
                    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[24px] bg-red-50 p-5 text-center text-red-900 dark:bg-red-500/15 dark:text-red-100">
                        <AlertTriangle className="h-8 w-8" aria-hidden="true" />
                        <p className="text-xl font-semibold" dir="auto">{t("till.pay.overPaid", { paid: formatIqdNumber(paidSoFar(parts)), total: formatIqdNumber(total) })}</p>
                        <p className="text-base" dir="auto">{t("till.pay.overPaidHint")}</p>
                    </div>
                ) : picking ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[24px] bg-[var(--card-border)]/30 p-5 text-center">
                        <p className="text-xl font-semibold text-foreground" dir="auto">{t("till.pay.pickRest")}</p>
                        <p className="text-7xl font-bold tabular-nums tracking-tight text-foreground">
                            {formatIqdNumber(rest)} <span className="text-2xl font-semibold text-muted">{t("till.iqd")}</span>
                        </p>
                        <p className="text-base text-muted-foreground" dir="auto">{t("till.pay.pickRestHint")}</p>
                    </div>
                ) : method === "cash" ? (
                    <div className="flex min-h-0 flex-1 flex-col gap-3">
                        {/* One slim row of white notes; each keeps its note colour as a small band so the hand finds it. */}
                        <div className="grid grid-cols-7 gap-2">
                            {KEY_NOTES.map((note) => (
                                <div key={note} className="flex flex-col gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => tapNote(note)}
                                        aria-label={notes[note] ? `${formatIqdNumber(note)} ×${notes[note]}` : formatIqdNumber(note)}
                                        className={cn(
                                            "flex h-24 w-full flex-col justify-between rounded-2xl border bg-[var(--card-bg)] p-3 text-left text-lg font-bold tabular-nums text-foreground transition-transform active:scale-[0.97]",
                                            notes[note] ? "border-2 border-[var(--ink)] dark:border-white" : "border-[var(--card-border)]",
                                        )}
                                    >
                                        <span className="h-2 w-10 rounded-full" style={{ background: NOTE_TILES[note] }} aria-hidden="true" />
                                        <span className="flex items-center justify-between gap-1">
                                            {formatIqdNumber(note)}
                                            {notes[note] ? <span className={cn("rounded-full px-2 py-0.5 text-xs", INK_BUTTON)}>×{notes[note]}</span> : null}
                                        </span>
                                    </button>
                                    {/* Under the tile, not on it: fast repeat taps on a note never take one back by mistake. Space is kept so the row does not jump. */}
                                    <button
                                        type="button"
                                        onClick={() => untapNote(note)}
                                        disabled={!notes[note]}
                                        aria-hidden={notes[note] ? undefined : true}
                                        tabIndex={notes[note] ? undefined : -1}
                                        aria-label={t("till.pay.takeOne", { note: formatIqdNumber(note) })}
                                        className={cn(
                                            "flex h-10 w-full items-center justify-center rounded-xl border border-stone-400 bg-[var(--card-bg)] text-foreground dark:border-white/25",
                                            !notes[note] && "invisible",
                                        )}
                                    >
                                        <Minus className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-[2fr_2fr_1fr] gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setNotes({});
                                    setTyped(formatIqdNumber(rest));
                                }}
                                className="flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--ink)] bg-[var(--card-bg)] px-4 text-base font-bold text-foreground transition-transform active:scale-[0.97] dark:border-white/60"
                            >
                                {typed !== null && parseDinars(typed) === rest ? <Check className="h-5 w-5" aria-hidden="true" /> : <Equal className="h-5 w-5 text-muted" aria-hidden="true" />}
                                {t("till.pay.exact")}
                                <span className="font-semibold tabular-nums text-muted">{formatIqdNumber(rest)}</span>
                            </button>
                            <input
                                value={typed ?? ""}
                                onChange={(e) => {
                                    setNotes({});
                                    setTyped(e.target.value);
                                }}
                                placeholder={t("till.pay.typeAmount")}
                                aria-label={t("till.pay.typeAmount")}
                                inputMode="numeric"
                                className="h-14 min-w-0 rounded-2xl border border-stone-400 dark:border-white/25 bg-[var(--card-bg)] px-4 text-center text-base font-semibold tabular-nums text-foreground outline-none placeholder:text-foreground focus:border-[var(--ink)]"
                            />
                            <button type="button" onClick={clear} className="h-14 rounded-2xl border border-stone-400 dark:border-white/25 bg-[var(--card-bg)] text-base font-semibold text-foreground">
                                {t("till.pay.clear")}
                            </button>
                        </div>

                        <div
                            className={cn(
                                "flex min-h-[220px] flex-1 flex-col justify-center gap-3 rounded-[24px] p-6",
                                result.ok
                                    ? "bg-[#E3F6DA] text-[#14532D] dark:bg-emerald-500/15 dark:text-emerald-200"
                                    : given > 0
                                      ? "bg-[#FDE2E2] text-[#9B1C1C] dark:bg-red-500/15 dark:text-red-200"
                                      : "bg-[var(--card-border)]/40 text-foreground",
                            )}
                            aria-live="polite"
                        >
                            <span className="text-lg font-semibold" dir="auto">
                                {result.ok ? t("till.pay.giveBack") : given > 0 ? t("till.pay.shortBy") : t("till.pay.short")}
                                <span className="font-normal opacity-80"> · <bdi>{given > 0 ? t("till.pay.gave", { amount: formatIqdNumber(given) }) : t("till.pay.tapNotes")}</bdi></span>
                            </span>
                            <span className="text-left text-7xl font-bold tabular-nums tracking-tight">{formatIqdNumber(result.ok ? change : result.short)}</span>
                            <span className="flex min-h-9 flex-wrap gap-2">
                                {change > 0 &&
                                    changeInNotes(change).map(({ note, count }) => (
                                        <span key={note} className="inline-flex items-center gap-2 rounded-xl bg-[var(--card-bg)] px-3 py-1.5 text-sm font-bold tabular-nums text-foreground">
                                            <span className="h-2 w-4 rounded-full" style={{ background: NOTE_TILES[note] }} aria-hidden="true" />
                                            {count} × {formatIqdNumber(note)}
                                        </span>
                                    ))}
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-[24px] bg-[var(--card-border)]/30 p-5 text-center">
                        {payQr[method] && (
                            <img
                                src={payQr[method]}
                                alt={t("till.pay.qrAlt", { method: t(`till.pay.method.${method}`) })}
                                className="h-56 w-56 shrink-0 rounded-3xl bg-white object-contain p-3 shadow-sm"
                            />
                        )}
                        <div className="flex flex-col items-center gap-1">
                            <p className="text-base text-muted" dir="auto">
                                {partEmpty
                                    ? t("till.pay.typePartHint")
                                    : payQr[method]
                                      ? t("till.pay.qrScan", { method: t(`till.pay.method.${method}`) })
                                      : t("till.pay.takeOn", { method: t(`till.pay.method.${method}`), amount: formatIqdNumber(due) })}
                            </p>
                            <p className={cn("text-5xl font-bold tabular-nums tracking-tight", partEmpty ? "text-muted-foreground" : "text-foreground")}>{partEmpty ? "—" : formatIqdNumber(due)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <div role="radiogroup" data-slide-pick="" className="flex rounded-2xl border border-stone-400 dark:border-white/25 p-1 [--pick-bg:var(--ink)] dark:[--pick-bg:var(--primary)] [--pick-radius:12px]">
                                {[
                                    { all: true, label: t("till.pay.allOfIt") },
                                    { all: false, label: t("till.pay.partOnly") },
                                ].map((o) => {
                                    const on = o.all === (typed === null);
                                    return (
                                        <button
                                            key={o.label}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            onClick={() => {
                                                setTyped(o.all ? null : "");
                                                setNoticeIn(false);
                                            }}
                                            className={cn("h-11 rounded-xl px-5 text-base font-semibold", on ? INK_BUTTON : "text-foreground")}
                                        >
                                            {o.label}
                                        </button>
                                    );
                                })}
                            </div>
                            {typed !== null && (
                                <input
                                    value={typed}
                                    onChange={(e) => {
                                        setTyped(e.target.value);
                                        setNoticeIn(false);
                                    }}
                                    inputMode="numeric"
                                    autoFocus
                                    placeholder={t("till.pay.partAmount")}
                                    aria-label={t("till.pay.partAmount")}
                                    className="h-12 w-40 rounded-2xl border border-stone-400 dark:border-white/25 bg-[var(--card-bg)] px-4 text-center font-semibold tabular-nums text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-[var(--ink)]"
                                />
                            )}
                        </div>
                        <button
                            type="button"
                            role="checkbox"
                            aria-checked={noticeIn}
                            onClick={() => setNoticeIn((v) => !v)}
                            // Nothing to confirm until the part's amount is typed.
                            disabled={partEmpty}
                            className={cn(
                                "flex h-14 items-center gap-3 rounded-2xl border px-5 text-base font-semibold disabled:opacity-40",
                                noticeIn ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" : "border-stone-400 dark:border-white/25 bg-[var(--card-bg)] text-foreground",
                            )}
                        >
                            <span className={cn("flex h-6 w-6 items-center justify-center rounded-md border-2", noticeIn ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-500 dark:border-white/50")}>
                                {noticeIn && <Check className="h-4 w-4" aria-hidden="true" />}
                            </span>
                            <span dir="auto">{t(method === "card" ? "till.pay.cardIn" : "till.pay.noticeIn", { method: t(`till.pay.method.${method}`), amount: formatIqdNumber(due) })}</span>
                        </button>
                    </div>
                )}

                {failed && (
                    <p role="alert" className="mt-auto flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-900 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-100">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                        <span dir="auto">{failed}</span>
                    </p>
                )}

                <div className={cn("flex gap-2", !failed && "mt-auto")}>
                    {canSplit && (
                        <button
                            type="button"
                            onClick={() => {
                                setParts(addPartPayment(total, parts, method, partAmount));
                                clear();
                                setLastPart(method);
                                setMethod(null);
                            }}
                            // FIB and ZainCash money counts only once its notice is ticked, part payments included.
                            disabled={needsNotice && !noticeIn}
                            // When the money given falls short, splitting is the only way on, so it becomes the main button.
                            className={cn(
                                "h-16 min-w-0 flex-1 rounded-2xl px-4 text-base font-semibold leading-tight",
                                result.ok && !partial ? "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground" : INK_BUTTON,
                                "disabled:border-transparent disabled:bg-[var(--card-border)] disabled:text-foreground/70 dark:disabled:bg-white/10 dark:disabled:text-white/70",
                            )}
                        >
                            <span dir="auto">{t("till.pay.splitOff", { amount: formatIqdNumber(partAmount), method: t(`till.pay.method.${method}`), rest: formatIqdNumber(rest - partAmount) })}</span>
                        </button>
                    )}
                    {!partial && (
                        <button
                            type="button"
                            onClick={complete}
                            disabled={picking || !result.ok || pending || overPaid || partEmpty || (needsNotice && !noticeIn)}
                            // Not ready yet is a state the cashier reads ("waiting for the FIB notice"), so it stays legible instead of fading.
                            className={cn("h-16 flex-1 rounded-2xl text-xl font-bold disabled:bg-[var(--card-border)] disabled:text-foreground/70 dark:disabled:bg-white/10 dark:disabled:text-white/70", INK_BUTTON)}
                        >
                            {pending
                                ? t("till.pay.saving")
                                : overPaid
                                  ? t("till.pay.overPaidShort")
                                  : partEmpty
                                    ? t("till.pay.typePart")
                                    : picking
                                  ? t("till.pay.pickFirst")
                                  : change > 0
                                  ? t("till.pay.completeChange", { change: formatIqdNumber(change) })
                                  : needsNotice
                                    ? noticeIn
                                        ? <span dir="auto">{t("till.pay.completeNotice", { amount: formatIqdNumber(due) })}</span>
                                        : <span dir="auto">{t(method === "card" ? "till.pay.waitCard" : "till.pay.waitNotice", { method: t(`till.pay.method.${method}`) })}</span>
                                    : t("till.pay.complete")}
                        </button>
                    )}
                </div>
            </div>

            <aside className="flex w-[420px] shrink-0 flex-col border-l border-[var(--card-border)] bg-[var(--card-bg)]">
                {(ticket.customerName.trim() || ticket.phone.trim()) && (
                    <p className="flex items-center gap-2 border-b border-[var(--card-border)] px-4 py-3 text-sm font-semibold text-foreground">
                        <UserRound className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        {ticket.customerName.trim() && <span className="truncate" dir="auto">{ticket.customerName.trim()}</span>}
                        {ticket.phone.trim() && <span className="shrink-0 font-normal tabular-nums text-muted">{ticket.phone.trim()}</span>}
                    </p>
                )}
                <div className="flex flex-col gap-1.5 border-b border-[var(--card-border)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("till.cart.items", { count: ticket.cart.reduce((s, l) => s + l.quantity, 0) })}</p>
                    {ticket.cart.map((l) => (
                        <p key={l.key} className="flex justify-between gap-3 text-sm text-foreground">
                            <span className="truncate" dir="auto">
                                {l.name}
                                {l.variant_name ? ` ${l.variant_name}` : ""}
                                {l.quantity > 1 ? ` × ${l.quantity}` : ""}
                            </span>
                            <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                                {l.list_price > l.price && <span className="text-xs text-muted line-through">{formatIqdNumber(l.list_price * l.quantity)}</span>}
                                {formatIqdNumber(l.price * l.quantity)}
                            </span>
                        </p>
                    ))}
                    {ticket.discount > 0 && (
                        <p className="flex justify-between text-sm text-foreground">
                            <span>{t("till.cart.discount")}</span>
                            <span className="tabular-nums">−{formatIqdNumber(ticket.discount)}</span>
                        </p>
                    )}
                    {saved > 0 && (
                        <p className="flex justify-between text-sm font-semibold text-[#14532D] dark:text-emerald-300">
                            <span dir="auto">{t("till.done.saved")}</span>
                            <span className="tabular-nums">{formatIqdNumber(saved)}</span>
                        </p>
                    )}
                    <p className="mt-1 flex justify-between border-t border-[var(--card-border)] pt-2 text-base font-bold text-foreground">
                        <span>{t("till.cart.total")}</span>
                        <span className="tabular-nums">{formatIqdNumber(total)}</span>
                    </p>
                    {parts.map((p, i) => (
                        <p key={i} className="flex justify-between text-sm text-foreground">
                            <span dir="auto">{t("till.pay.paidBy", { method: t(`till.pay.method.${p.method}`) })}</span>
                            <span className="tabular-nums">−{formatIqdNumber(p.amount)}</span>
                        </p>
                    ))}
                    {parts.length > 0 && (
                        <p className="flex justify-between text-base font-bold text-foreground">
                            <span dir="auto">{t("till.pay.leftToPay")}</span>
                            <span className="tabular-nums">{formatIqdNumber(rest)}</span>
                        </p>
                    )}
                    <button type="button" onClick={onBack} disabled={pending} className="mt-2 h-12 rounded-2xl border border-[var(--card-border)] text-sm font-semibold text-foreground">
                        {t("till.pay.backToCart")}
                    </button>
                </div>
                <Toggle on={print} onChange={onPrint} label={t("till.pay.printReceipt")} />
                <p className="flex min-h-14 items-center gap-2 border-b border-[var(--card-border)] px-4 text-xs text-muted" dir="auto">
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t("till.pay.whatsappReceipt")}: {hasPhone ? t("till.pay.whatsappAfter") : t("till.pay.noPhone")}
                </p>
                <p className="text-left p-4 text-xs text-muted" dir="auto">{t("till.pay.note")}</p>
            </aside>
        </div>
    );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => onChange(!on)}
            className="flex min-h-14 items-center gap-3 border-b border-[var(--card-border)] px-4 text-left disabled:opacity-50"
        >
            <span
                className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2",
                    on ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-(--primary) dark:bg-(--primary) dark:text-(--primary-fg)" : "border-[var(--card-border)]",
                )}
            >
                {on && <Check className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span className="flex-1 text-sm font-semibold text-foreground">{label}</span>
        </button>
    );
}
