"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { AlertTriangle, Ban, Check, Gift, Hash, Keyboard, Package, PackageCheck, PackageOpen, ScanLine, Smartphone, Truck, Undo2, X, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { ProductThumb } from "@/components/products/product-thumb";
import { ShopperRequestChip } from "@/components/orders/card/shopper-request-chip";
import { DeskChip } from "@/components/printing/desk-chip";
import { useAuth } from "@/components/auth/auth-provider";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { useLanguage } from "@/hooks/use-language";
import { useOrderPackActions } from "@/hooks/use-order-packs";
import { useSerialActions, useSerialProducts } from "@/hooks/use-order-serials";
import { usePackBarcodes } from "@/hooks/use-pack-barcodes";
import { usePackPairing } from "@/hooks/use-pack-pairing";
import { usePackingStation, type OpenParcel, type PackNotice } from "@/hooks/use-packing-station";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import { PACK_REASONS, type OrderPack, type PackReason } from "@/lib/packing/order-packs";
import { serialsLeft, serialTarget, stickerConfirms, type BarcodeBook, type PackLine } from "@/lib/packing/pack-scan";
import { primeOnFirstGesture } from "@/lib/returns/sounds";
import { cn } from "@/lib/utils";
import type { Order } from "@/lib/supabase";
import { PackingBox } from "./packing-box";

interface PackingStationProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The ticked orders: what this visit means to pack (the progress bar counts these). */
    run: readonly Order[];
    /** Every order on the desk: a label outside the ticked set still opens. */
    orders: readonly Order[];
    packs: ReadonlyMap<string, OrderPack>;
    onDeskChanged: () => void;
    /** Leaves the station and opens the ship window with the packed orders ticked. */
    onShipPacked: () => void;
}

const NO_BARCODES: BarcodeBook = new Map();

/**
 * The packing station: scan a parcel's label, see what goes in it, confirm
 * each product (its barcode, or a tap on its photo when it has none), scan the
 * serial number of each piece the shop tracks that way, and the parcel is
 * saved as packed with who and when. Nothing here ships: the desk's
 * own buttons do that, and the one-click run works as before.
 */
export function PackingStation({ open, onOpenChange, run, orders, packs, onDeskChanged, onShipPacked }: PackingStationProps) {
    const { t, language } = useLanguage();
    const { user } = useAuth();
    const members = useTenantMembers();
    const actions = useOrderPackActions();
    const barcodes = usePackBarcodes(open);
    const { tracked: serialProducts, stickers: stickerProducts } = useSerialProducts(open);
    const serialActions = useSerialActions();
    const station = usePackingStation({ orders, packs, barcodes: barcodes.data ?? NO_BARCODES, actions, serialProducts, stickerProducts, serialActions, onDeskChanged });
    const pairing = usePackPairing(open, station.scan);

    const [code, setCode] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);
    const [qr, setQr] = useState("");
    useEffect(() => {
        if (open) primeOnFirstGesture();
    }, [open]);
    useEffect(() => {
        if (!open || !pairing.pairingUrl) return;
        let live = true;
        QRCode.toDataURL(pairing.pairingUrl, { width: 220, margin: 1 }).then(
            (url) => live && setQr(url),
            () => live && setQr(""),
        );
        return () => {
            live = false;
        };
    }, [open, pairing.pairingUrl]);

    const packedInRun = run.filter((o) => packs.get(o.id)?.state === "packed").length;
    const allDone = run.length > 0 && packedInRun === run.length;
    const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
    const recent = useMemo(
        () =>
            [...packs.values()]
                .filter((pack) => byId.has(pack.orderId))
                .sort((a, b) => b.packedAt.localeCompare(a.packedAt))
                .slice(0, 30),
        [packs, byId],
    );
    const clock = new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Baghdad" });
    const nameOf = (userId: string | null) =>
        userId !== null && userId === user?.id
            ? t("packing.station.you")
            : (members.data?.find((m) => m.user_id === userId)?.display_name ?? t("packing.station.someone"));

    // The piece whose serial number comes next: the box and the line say so.
    const serialLine = station.parcel ? serialTarget(station.parcel.lines, station.parcel.confirmed, station.parcel.serials) : null;
    const nextPiece = serialLine ? serialLine.quantity - serialsLeft(serialLine, station.parcel?.serials ?? new Map()) + 1 : 0;
    const inputHint =
        serialLine && station.parcel?.confirmed.has(serialLine.key)
            ? t(serialLine.sticker ? "packing.station.inputSticker" : "packing.station.inputSerial", { piece: nextPiece, total: serialLine.quantity })
            : t(station.parcel ? "packing.station.inputProduct" : "packing.station.inputLabel");

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        const value = code.trim();
        setCode("");
        if (value) void station.scan(value);
    };
    // A USB scanner types into whatever holds the focus: give it back to the box after every click.
    const refocus = () => inputRef.current?.focus();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent flush hideCloseButton className="bidi-text gap-0 md:h-[min(88vh,820px)] md:max-w-[1120px]" onClick={refocus}>
                <div className="flex h-full min-h-0 flex-col">
                    <header className="flex items-center gap-4 border-b border-[var(--card-border)] px-6 py-4">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--ink)] text-white dark:bg-white/10">
                            <PackageCheck className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">{t("packing.station.title")}</DialogTitle>
                            <DialogDescription className="sr-only">{t("packing.station.waitBody")}</DialogDescription>
                        </div>
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--background)]">
                                <div
                                    className="h-full rounded-full bg-emerald-600 transition-[width] duration-300"
                                    style={{ width: run.length > 0 ? `${Math.round((packedInRun / run.length) * 100)}%` : "0%" }}
                                />
                            </div>
                            <bdi data-testid="pack-progress" className="shrink-0 font-mono text-sm font-semibold tabular-nums text-foreground">
                                {t("packing.group.progress", { done: packedInRun, total: run.length })}
                            </bdi>
                        </div>
                        <Popover>
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    className={cn(
                                        "flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold",
                                        pairing.phoneConnected
                                            ? "border-emerald-600 text-emerald-700 dark:text-emerald-300"
                                            : "border-[var(--card-border)] text-foreground hover:bg-[var(--background)]",
                                    )}
                                >
                                    <Smartphone className="h-4 w-4" />
                                    {t(pairing.phoneConnected ? "packing.station.phoneOn" : "packing.station.phone")}
                                </button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-[280px] p-4 text-center">
                                {qr && <Image src={qr} alt={t("packing.station.phone")} width={220} height={220} unoptimized className="mx-auto rounded-xl" />}
                                <p dir="auto" className="mt-2 text-xs text-muted">{t("packing.station.phoneHelp")}</p>
                            </PopoverContent>
                        </Popover>
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-[var(--background)] hover:text-foreground"
                        >
                            <X className="h-4 w-4" /> {t("packing.station.exit")}
                        </button>
                    </header>

                    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px]">
                        <main className="flex min-h-0 flex-col gap-4 overflow-y-auto p-6">
                            <form onSubmit={submit} className="flex gap-2">
                                <div className="relative flex-1">
                                    <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                                    <input
                                        ref={inputRef}
                                        autoFocus
                                        value={code}
                                        onChange={(e) => setCode(e.target.value)}
                                        data-testid="pack-scan-input"
                                        placeholder={inputHint}
                                        aria-label={inputHint}
                                        autoComplete="off"
                                        dir="auto"
                                        className="h-11 w-full rounded-xl border border-[var(--card-border)] bg-[var(--background)] pl-9 pr-3 font-mono text-sm text-foreground outline-none focus:border-[var(--foreground)]"
                                    />
                                </div>
                                <button type="submit" className="h-11 rounded-xl bg-[var(--ink)] px-5 text-sm font-semibold text-white">
                                    {t("packing.station.open")}
                                </button>
                            </form>

                            {station.notice && <NoticeBand notice={station.notice} busy={station.busy} onUndo={(id) => void station.undo(id)} onClose={station.clearNotice} />}

                            {station.parcel ? (
                                <ParcelStage
                                    parcel={station.parcel}
                                    busy={station.busy}
                                    onTap={station.tapLine}
                                    onLeave={station.leave}
                                    onCannot={(reason, note) => void station.cannotPack(reason, note)}
                                    onDropSerial={station.dropSerial}
                                    onAnswerSerial={station.answerSerial}
                                    onWithoutSerials={station.packWithoutSerials}
                                />
                            ) : allDone ? (
                                <div className="grid flex-1 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
                                    <div>
                                        <PackageCheck className="mx-auto h-12 w-12 text-emerald-700 dark:text-emerald-300" />
                                        <p className="mt-3 text-xl font-bold text-foreground">{t("packing.station.allDone")}</p>
                                        <button type="button" onClick={onShipPacked} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--ink)] px-6 text-sm font-semibold text-white">
                                            <Truck className="h-4 w-4" /> {t("packing.bar.shipPacked", { count: packedInRun })}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid flex-1 place-items-center rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center">
                                    <div>
                                        <ScanLine className="mx-auto h-14 w-14 text-muted" />
                                        <p className="mt-3 text-2xl font-bold tracking-tight text-foreground">{t("packing.station.waitTitle")}</p>
                                        <p className="mt-1 text-sm text-muted">{t("packing.station.waitBody")}</p>
                                    </div>
                                </div>
                            )}
                        </main>

                        <aside className="flex min-h-0 flex-col border-t border-[var(--card-border)] bg-[var(--background)] md:border-l md:border-t-0">
                            <h3 className="px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">{t("packing.station.recent")}</h3>
                            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
                                {recent.length === 0 && <li className="px-1 py-6 text-center text-xs text-muted">{t("packing.station.recentEmpty")}</li>}
                                {recent.map((pack) => {
                                    const order = byId.get(pack.orderId);
                                    if (!order) return null;
                                    return (
                                        <li key={pack.orderId} data-pack-row={pack.orderId} className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2">
                                            <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-white", pack.state === "packed" ? "bg-emerald-600" : "bg-amber-600")}>
                                                {pack.state === "packed" ? <Check className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-foreground">{order.customer_name}</span>
                                                <span className="block truncate text-[11px] text-muted">
                                                    <span className="font-mono tabular-nums">{labelReceiptNumber(order.order_id)}</span> · {nameOf(pack.packedBy)} ·{" "}
                                                    {pack.state === "cannot" && pack.reason ? t(`packing.reason.${pack.reason}`) : clock.format(new Date(pack.packedAt))}
                                                </span>
                                            </span>
                                            <button
                                                type="button"
                                                disabled={station.busy}
                                                onClick={() => void station.undo(pack.orderId)}
                                                title={t("packing.station.undo")}
                                                aria-label={t("packing.station.undo")}
                                                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-[var(--background)] hover:text-foreground disabled:opacity-40"
                                            >
                                                <Undo2 className="h-3.5 w-3.5" />
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            <PackingBox parcel={station.parcel} packedId={station.notice?.kind === "packed" ? station.notice.order.id : null} />
                        </aside>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

const NOTICE_TONE = {
    good: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
    bad: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
    warn: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
} as const;

interface NoticeView {
    tone: keyof typeof NOTICE_TONE;
    Icon: LucideIcon;
    title: string;
    body?: string;
    /** The order whose packing can be undone from the band. */
    undo?: string;
}

function noticeView(notice: PackNotice, t: ReturnType<typeof useLanguage>["t"]): NoticeView {
    const who = "order" in notice ? `${notice.order.customer_name} · ${labelReceiptNumber(notice.order.order_id)}` : "";
    switch (notice.kind) {
        case "packed":
            return { tone: "good", Icon: Check, title: t("packing.notice.packed"), body: who, undo: notice.order.id };
        case "cannot":
            return { tone: "warn", Icon: Ban, title: t("packing.notice.cannot"), body: who, undo: notice.order.id };
        case "wrong":
            return { tone: "bad", Icon: AlertTriangle, title: t("packing.notice.wrongTitle"), body: t("packing.notice.wrongBody") };
        case "already":
            return { tone: "warn", Icon: PackageCheck, title: t("packing.notice.already"), body: who, undo: notice.order.id };
        case "gone":
            return { tone: "bad", Icon: Ban, title: t("packing.notice.goneTitle"), body: `${who} · ${t("packing.notice.goneBody")}` };
        case "notFound":
            return { tone: "warn", Icon: AlertTriangle, title: t("packing.notice.notFound", { code: notice.code }) };
        case "serialTwice":
            return { tone: "bad", Icon: AlertTriangle, title: t("packing.notice.serialTwice"), body: notice.code };
        case "notSticker":
            return { tone: "bad", Icon: AlertTriangle, title: t("packing.notice.notSticker"), body: t("packing.notice.notStickerBody") };
        case "arabicKeys":
            return { tone: "warn", Icon: Keyboard, title: t("packing.notice.arabicKeys") };
        case "whichPiece":
            return { tone: "warn", Icon: AlertTriangle, title: t("packing.notice.whichPiece"), body: t("packing.notice.whichPieceBody") };
        case "failed":
            return { tone: "bad", Icon: AlertTriangle, title: t("packing.notice.failed"), body: notice.message };
    }
}

function NoticeBand({ notice, busy, onUndo, onClose }: { notice: PackNotice; busy: boolean; onUndo: (orderId: string) => void; onClose: () => void }) {
    const { t } = useLanguage();
    const view = noticeView(notice, t);
    const { undo } = view;
    return (
        <div role="status" data-testid={`pack-notice-${notice.kind}`} className={cn("flex items-center gap-3 rounded-2xl border px-4 py-3", NOTICE_TONE[view.tone])}>
            <view.Icon className="h-6 w-6 shrink-0" />
            <div className="min-w-0 flex-1">
                <p dir="auto" className="text-left text-base font-bold">{view.title}</p>
                {view.body && <p dir="auto" className="truncate text-left text-sm opacity-80">{view.body}</p>}
            </div>
            {undo && (
                <button type="button" disabled={busy} onClick={() => onUndo(undo)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-current/30 px-3 text-sm font-semibold disabled:opacity-50">
                    <Undo2 className="h-4 w-4" /> {t("packing.station.undo")}
                </button>
            )}
            <button type="button" onClick={onClose} aria-label={t("packing.pull.close")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
            </button>
        </div>
    );
}

interface ParcelStageProps {
    parcel: OpenParcel;
    busy: boolean;
    onTap: (key: string) => void;
    onLeave: () => void;
    onCannot: (reason: PackReason, note: string) => void;
    onDropSerial: (lineKey: string, serial: string) => void;
    onAnswerSerial: (keep: boolean) => void;
    onWithoutSerials: () => void;
}

function ParcelStage({ parcel, busy, onTap, onLeave, onCannot, onDropSerial, onAnswerSerial, onWithoutSerials }: ParcelStageProps) {
    const { t } = useLanguage();
    const [reasonOpen, setReasonOpen] = useState(false);
    const [reason, setReason] = useState<PackReason>("out_of_stock");
    const [note, setNote] = useState("");
    const { order, lines, confirmed, serials, serialAsk } = parcel;
    const left = lines.filter((line) => !confirmed.has(line.key)).length;
    const numbersLeft = lines.reduce((sum, line) => sum + serialsLeft(line, serials), 0);
    // Nothing is missing: the parcel is being saved, or its save failed and waits for another try.
    const complete = left === 0 && numbersLeft === 0;

    return (
        <section data-testid="pack-parcel" className="flex flex-col gap-4 rounded-2xl border border-[var(--foreground)] p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate text-2xl font-bold tracking-tight text-foreground">{order.customer_name}</p>
                    <ShopperRequestChip request={order.shopper_request} className="mt-1" />
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                        <span className="font-mono tabular-nums">{labelReceiptNumber(order.order_id)}</span>
                        <span aria-hidden>·</span>
                        <span className="truncate">{order.city}</span>
                    </p>
                </div>
                {!complete && <bdi className="rounded-full bg-[var(--background)] px-3 py-1 text-sm font-semibold text-foreground">{left === 0 ? t("packing.station.serialsLeft", { count: numbersLeft }) : t("packing.station.linesLeft", { count: left })}</bdi>}
            </div>

            {serialAsk && (
                <div role="alert" data-testid="pack-serial-ask" className={cn("flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3", NOTICE_TONE.warn)}>
                    <AlertTriangle className="h-6 w-6 shrink-0" />
                    <div className="min-w-0 flex-1">
                        <p dir="auto" className="text-left text-base font-bold">{t("packing.serial.askTitle", { serial: serialAsk.serial })}</p>
                        <p dir="auto" className="text-left text-sm opacity-80">
                            {t("packing.serial.askBody", { customer: serialAsk.elsewhere.customerName, id: labelReceiptNumber(serialAsk.elsewhere.orderId) })}
                        </p>
                    </div>
                    <button type="button" onClick={() => onAnswerSerial(false)} className="h-9 rounded-xl bg-[var(--ink)] px-4 text-sm font-semibold text-white">
                        {t("packing.serial.askOther")}
                    </button>
                    <button type="button" onClick={() => onAnswerSerial(true)} className="h-9 rounded-xl border border-current/30 px-3 text-sm font-semibold">
                        {t("packing.serial.askKeep")}
                    </button>
                </div>
            )}

            <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                {lines.map((line) => (
                    <LineCard
                        key={line.key}
                        line={line}
                        confirmed={confirmed.has(line.key)}
                        serials={serials.get(line.key) ?? []}
                        busy={busy}
                        onTap={() => onTap(line.key)}
                        onDropSerial={(serial) => onDropSerial(line.key, serial)}
                    />
                ))}
            </ul>

            {reasonOpen ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                    <p className="text-sm font-semibold text-foreground">{t("packing.station.cannot")}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {PACK_REASONS.map((r) => (
                            <button
                                key={r}
                                type="button"
                                aria-pressed={reason === r}
                                onClick={() => setReason(r)}
                                className={cn(
                                    "h-9 rounded-xl border px-3 text-sm font-medium",
                                    reason === r ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground",
                                )}
                            >
                                {t(`packing.reason.${r}`)}
                            </button>
                        ))}
                    </div>
                    <input
                        value={note}
                        maxLength={200}
                        onChange={(e) => setNote(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder={t("packing.station.notePlaceholder")}
                        aria-label={t("packing.station.notePlaceholder")}
                        dir="auto"
                        className="mt-2 h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-sm text-foreground outline-none"
                    />
                    <div className="mt-3 flex justify-end gap-2">
                        <button type="button" onClick={() => setReasonOpen(false)} className="h-9 rounded-xl px-3 text-sm font-medium text-muted hover:text-foreground">
                            {t("packing.station.cancel")}
                        </button>
                        <button type="button" disabled={busy} onClick={() => onCannot(reason, note)} className="h-9 rounded-xl bg-[var(--ink)] px-4 text-sm font-semibold text-white disabled:opacity-50">
                            {t("packing.station.cannotSave")}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={onLeave} className="h-9 rounded-xl px-3 text-sm font-medium text-muted hover:text-foreground">
                        {t("packing.station.leave")}
                    </button>
                    <button
                        type="button"
                        onClick={() => setReasonOpen(true)}
                        className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--card-border)] px-3 text-sm font-semibold text-foreground hover:bg-[var(--background)]"
                    >
                        <Ban className="h-4 w-4" /> {t("packing.station.cannot")}
                    </button>
                    {/* Every product is right and only numbers are missing: a piece whose number is lost must not stop the parcel. */}
                    {left === 0 && !(complete && busy) && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onWithoutSerials}
                            data-testid="pack-without-serials"
                            className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--card-border)] px-3 text-sm font-semibold text-foreground hover:bg-[var(--background)] disabled:opacity-50"
                        >
                            <Check className="h-4 w-4" /> {t(complete ? "packing.station.saveAgain" : "packing.serial.without")}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}

interface LineCardProps {
    line: PackLine;
    /** The product is the right one; with a tracked product its numbers may still be missing. */
    confirmed: boolean;
    serials: readonly string[];
    busy: boolean;
    onTap: () => void;
    onDropSerial: (serial: string) => void;
}

function LineCard({ line, confirmed, serials, busy, onTap, onDropSerial }: LineCardProps) {
    const { t } = useLanguage();
    // A sticker says which product it is on, so it needs no barcode scan or tap before it.
    const awaitsSerial = (confirmed || stickerConfirms(line)) && line.serials && serials.length < line.quantity;
    const done = confirmed && !awaitsSerial;
    const nextStep =
        line.quantity > 1
            ? t(line.sticker ? "packing.sticker.next" : "packing.serial.next", { piece: serials.length + 1, total: line.quantity })
            : t(line.sticker ? "packing.sticker.nextOne" : "packing.serial.nextOne");
    return (
        <li className={cn("flex flex-col overflow-hidden rounded-2xl border", done ? "border-emerald-600" : awaitsSerial ? "border-[var(--foreground)]" : "border-[var(--card-border)]")}>
            <button
                type="button"
                disabled={confirmed || busy}
                onClick={onTap}
                data-testid="pack-line"
                data-pack-line={line.key}
                aria-label={t("packing.station.tapProduct")}
                className="relative grid aspect-square w-full place-items-center bg-[var(--background)] text-muted disabled:cursor-default"
            >
                {line.imageUrl ? <ProductThumb src={line.imageUrl} alt="" sizes="260px" /> : <Package className="h-12 w-12" />}
                {line.quantity > 1 && (
                    <bdi className="absolute left-2 top-2 rounded-xl bg-[var(--ink)] px-2.5 py-1 font-mono text-xl font-bold tabular-nums text-white">×{line.quantity}</bdi>
                )}
                {done && (
                    <span className="absolute inset-0 grid place-items-center bg-emerald-600/75 text-white">
                        <Check className="h-16 w-16" />
                    </span>
                )}
            </button>
            <div className="flex flex-col gap-1.5 p-3">
                <p className="text-sm font-semibold leading-snug text-foreground">
                    {line.name}
                    {line.variantName && <span className="font-normal text-muted"> · {line.variantName}</span>}
                </p>
                {(line.giftWrap || line.openBox) && (
                    <div className="flex flex-wrap gap-1">
                        {line.giftWrap && (
                            <DeskChip tone="info">
                                <Gift className="mr-1 h-3 w-3" /> {t("packing.chip.giftWrap")}
                            </DeskChip>
                        )}
                        {line.openBox && (
                            <DeskChip tone="warn">
                                <PackageOpen className="mr-1 h-3 w-3" /> {t("packing.chip.openBox")}
                            </DeskChip>
                        )}
                    </div>
                )}
                {serials.length > 0 && (
                    <ul className="flex flex-wrap gap-1">
                        {serials.map((serial) => (
                            <li key={serial} data-testid="pack-serial" className="flex max-w-full items-center gap-1 rounded-lg bg-[var(--background)] py-0.5 pl-2 pr-0.5 font-mono text-xs font-semibold text-foreground">
                                <bdi className="truncate">{serial}</bdi>
                                <button type="button" disabled={busy} onClick={() => onDropSerial(serial)} aria-label={t("packing.serial.drop", { serial })} className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-muted hover:text-foreground">
                                    <X className="h-3 w-3" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {awaitsSerial ? (
                    <p data-testid="pack-serial-next" className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                        <Hash className="h-4 w-4 shrink-0" aria-hidden />
                        <bdi>{nextStep}</bdi>
                    </p>
                ) : (
                    <p className={cn("text-xs", done ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-muted")}>
                        {done ? t("packing.station.lineOk") : t(line.barcode ? "packing.station.scanProduct" : "packing.station.tapProduct")}
                    </p>
                )}
            </div>
        </li>
    );
}
