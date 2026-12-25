"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { z } from "zod";
import { cn } from "@/lib/utils";
import { failureOf, sendJson } from "@/lib/send-json";
import {
  TOPUP_QUEUE_KEY,
  TRANSFER_NO_TYPED_MAX,
  transferRepeatLines,
  transferRepeatSchema,
  type TopupQueueItem,
} from "@/lib/topup-queue";
import { useTopupRowPatch } from "@/hooks/use-topup-row-patch";
import { useConsoleLang, useT } from "@/lib/console-lang";

const HEADING = "block text-xs font-semibold text-foreground/70";

const savedSchema = z.object({ transfer_no: z.string().nullable(), repeats: z.array(transferRepeatSchema) });

/** Saving the same number again changes nothing, so a lost answer may just be pressed again. */
const SAVE_UNSURE = "No answer came back, so the number may have been saved. Pressing again is safe.";
const SAVE_UNSURE_AR = "ما رجع جواب، فيمكن الرقم انحفظ. اضغط مرة ثانية، ماكو ضرر.";

/**
 * The transfer number staff read off the receipt (money desk q5), typed once.
 * The database cleans it and checks every shop's receipts: a number already
 * on another receipt gets a warning line, a stronger one when that receipt is
 * another shop's.
 */
export function ReceiptTransferNumber({ row, canWrite, now }: { row: TopupQueueItem; canWrite: boolean; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const unsure = t(SAVE_UNSURE, SAVE_UNSURE_AR);
  const queryClient = useQueryClient();
  const patchRow = useTopupRowPatch();
  // Null until someone types, so a number saved meanwhile (a colleague's, or the reader's) shows by itself.
  const [typed, setTyped] = useState<string | null>(null);
  const number = typed ?? row.transfer_no ?? "";
  const save = useMutation({
    mutationFn: async (transferNo: string) => {
      const answer = await sendJson(
        `/api/wallet-topup-requests/${row.id}/transfer-number`,
        { transfer_no: transferNo },
        "POST",
        unsure,
      );
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Could not save the transfer number.", "ما كدرنا نحفظ رقم التحويل."), unsure);
      return savedSchema.parse(answer.data);
    },
    onSuccess: (saved) => {
      setTyped(null);
      patchRow(row.id, () => ({ transfer_no: saved.transfer_no, transfer_no_repeats: saved.repeats }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });
  const unchanged = number.trim() === (row.transfer_no ?? "");
  const repeats = transferRepeatLines(row.transfer_no_repeats, new Date(now), lang);
  const inputId = `transfer-${row.id}`;

  return (
    <section className="space-y-2" aria-label={t("Transfer number", "رقم التحويل")} data-testid="receipt-transfer-no">
      {canWrite ? (
        <label htmlFor={inputId} className={HEADING}>
          {t("Transfer no.", "رقم التحويل")}
        </label>
      ) : (
        <h3 className={HEADING}>{t("Transfer no.", "رقم التحويل")}</h3>
      )}
      {canWrite ? (
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            value={number}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={TRANSFER_NO_TYPED_MAX}
            autoComplete="off"
            spellCheck={false}
            placeholder={t("From the receipt", "من الوصل")}
            className="min-w-0 flex-1 rounded-xl bg-white/80 px-3 py-1.5 text-sm font-semibold tabular-nums ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
          />
          <button
            type="button"
            onClick={() => save.mutate(number.trim())}
            disabled={unchanged || save.isPending}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-background disabled:opacity-40"
          >
            {save.isPending && <Loader2 className="h-3 w-3 motion-safe:animate-spin" />}
            {t("Save", "احفظ")}
          </button>
        </div>
      ) : (
        <p className="text-sm font-semibold tabular-nums text-foreground">
          {row.transfer_no ?? t("None yet", "ماكو بعد")}
        </p>
      )}
      {save.isError && <p className="text-xs text-[var(--ink-red)]">{save.error.message}</p>}
      {repeats.map((line) => (
        <p
          key={line.text}
          className={cn(
            "flex items-start gap-1 text-xs text-[var(--ink-red)]",
            line.otherShop ? "rounded-lg bg-red-500/10 px-2 py-1 font-semibold" : "font-medium",
          )}
          data-testid="transfer-repeat"
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span className="name-dir">
            {line.intro}
            <bdi>{line.shop}</bdi>
            {line.shopNo}
            {line.after}
          </span>
        </p>
      ))}
    </section>
  );
}
