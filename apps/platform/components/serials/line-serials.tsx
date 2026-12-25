"use client";

import { useState } from "react";
import { Hash, X } from "lucide-react";
import { labelReceiptNumber } from "@/lib/dispatch-label";
import { SERIAL_SCAN_MAX } from "@/lib/serials/serials";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { AddSerialResult, LineSerialsView } from "@/hooks/use-order-line-serials";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { OW_CHIP_BTN, OW_FIELD } from "@/components/orders/order-window/ui";

type Refused = Exclude<AddSerialResult["kind"], "added" | "elsewhere">;

const REFUSED: Record<Refused, string> = {
    empty: "serials.badNumber",
    twice: "packing.notice.serialTwice",
    notSticker: "serials.notSticker",
    arabicKeys: "packing.notice.arabicKeys",
};

interface LineSerialsProps {
    view: LineSerialsView;
    quantity: number;
    canWrite: boolean;
    onAdd: (raw: string, sure?: boolean) => Promise<AddSerialResult>;
    onDrop: (serial: string) => Promise<void>;
}

/**
 * Under a product in the order window: the serial number of each piece, and a
 * box to add the missing ones (typed, or from a scanner, which sends Enter).
 * Nothing is drawn for a line with no numbers that needs none.
 */
export function LineSerials({ view, quantity, canWrite, onAdd, onDrop }: LineSerialsProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState<Exclude<AddSerialResult, { kind: "added" }> | null>(null);
    if (view.serials.length === 0 && view.missing === 0) return null;
    const fieldHint = t(view.sticker ? "serials.stickerPlaceholder" : "serials.placeholder");

    const add = async (raw: string, sure = false) => {
        setBusy(true);
        try {
            const result = await onAdd(raw, sure);
            setAnswer(result.kind === "added" ? null : result);
            if (result.kind === "added") {
                setText("");
                // The box stays for the next piece and leaves with the last one.
                if (view.missing <= 1) setOpen(false);
            }
        } catch {
            toast.error(t("serials.saveFailed"));
        } finally {
            setBusy(false);
        }
    };
    const drop = async (serial: string) => {
        setBusy(true);
        try {
            await onDrop(serial);
        } catch {
            toast.error(t("serials.saveFailed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mt-1.5" data-testid="line-serials">
            <div className="flex flex-wrap items-center gap-1.5">
                {view.serials.map((serial) => (
                    <span key={serial} className="group/serial inline-flex h-[24px] max-w-full items-center gap-1 rounded-full bg-[var(--background)] px-2 text-[12px] font-semibold text-foreground" title={t("serials.title")}>
                        <Hash className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
                        <bdi className="select-all truncate font-mono tabular-nums">{serial}</bdi>
                        {canWrite && (
                            <button type="button" disabled={busy} onClick={() => void drop(serial)} className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-muted hover:text-red-600 disabled:opacity-40" aria-label={t("packing.serial.drop", { serial })}>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                    </span>
                ))}
                {view.missing > 0 && !open && (
                    <button type="button" onClick={() => setOpen(true)} className={cn(OW_CHIP_BTN, "h-[24px] gap-1 rounded-[7px] px-2 text-[11.5px]")} data-testid="line-serial-add">
                        <Hash className="h-3 w-3" aria-hidden="true" />
                        <bdi dir={dir}>{quantity > 1 ? t("serials.addOf", { done: view.serials.length, total: quantity }) : t("serials.add")}</bdi>
                    </button>
                )}
            </div>
            {open && view.missing > 0 && (
                <form
                    className="mt-1.5 flex max-w-[340px] items-center gap-1.5"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!busy) void add(text);
                    }}
                >
                    <input
                        autoFocus
                        dir="auto"
                        value={text}
                        maxLength={SERIAL_SCAN_MAX}
                        onChange={(event) => { setText(event.target.value); setAnswer(null); }}
                        onKeyDown={(event) => {
                            if (event.key !== "Escape") return;
                            // Closes the box, not the whole window.
                            event.stopPropagation();
                            setOpen(false);
                            setAnswer(null);
                        }}
                        placeholder={fieldHint}
                        aria-label={fieldHint}
                        className={cn(OW_FIELD, "h-8 rounded-lg px-2.5 font-mono text-[12.5px]")}
                        data-testid="line-serial-field"
                    />
                    <button type="submit" disabled={busy || text.trim() === ""} className={cn(OW_CHIP_BTN, "h-8")}>{t("serials.save")}</button>
                </form>
            )}
            {answer && answer.kind !== "elsewhere" && (
                <p dir={dir} role="alert" className="mt-1 text-left text-[12px] font-semibold text-red-700 dark:text-red-300">{t(REFUSED[answer.kind])}</p>
            )}
            {answer?.kind === "elsewhere" && (
                <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-amber-800 dark:text-amber-200" data-testid="line-serial-elsewhere">
                    <bdi dir={dir}>{t("packing.serial.askBody", { customer: answer.order.customerName, id: labelReceiptNumber(answer.order.orderId) })}</bdi>
                    <button type="button" disabled={busy} onClick={() => void add(answer.serial, true)} className={cn(OW_CHIP_BTN, "h-[24px]")}>{t("packing.serial.askKeep")}</button>
                </div>
            )}
        </div>
    );
}
