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
import { useAskIds } from "@/hooks/use-ask-ids";
import { useConsoleLang, useT } from "@/lib/console-lang";

const HEADING = "block text-xs font-semibold text-foreground/70";
const HEADING_EN = "uppercase tracking-wide";

const savedSchema = z.object({ transfer_no: z.string().nullable(), repeats: z.array(transferRepeatSchema) });

/** Saving the same number again changes nothing, so a lost answer may just be pressed again. */
const SAVE_UNSURE = "No answer came back, so the number may have been saved. Pressing again is safe.";
const SAVE_UNSURE_AR = "ما رجع جواب، فيمكن الرقم انحفظ. تكدر تدوس مرة ثانية بأمان.";

/**
 * The transfer number staff read off the receipt (money desk q5), typed once.
 * The database cleans it and checks every shop's receipts: a number already
 * on another receipt gets a warning line, a stronger one when that receipt is
 * another shop's.
 */
export function ReceiptTransferNumber({ row, canWrite, now }: { row: TopupQueueItem; canWrite: boolean; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const heading = cn(HEADING, lang === "ar" ? "tracking-normal" : HEADING_EN);
  const unsure = t(SAVE_UNSURE, SAVE_UNSURE_AR);
  const queryClient = useQueryClient();
  const patchRow = useTopupRowPatch();
  const [typed, setTyped] = useState(row.transfer_no ?? "");
  // One id per number saved, kept until it goes through: a save again after a lost answer logs once.
  const saveIds = useAskIds();
  const save = useMutation({
    mutationFn: async (transferNo: string) => {
      const { key, id } = saveIds.askId(["transfer_no", row.id, transferNo]);
      const answer = await sendJson(
        `/api/wallet-topup-requests/${row.id}/transfer-number`,
        { transfer_no: transferNo, request_id: id },
        "POST",
        unsure,
      );
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Could not save the transfer number.", "ما كدرنا نحفظ رقم التحويل."), unsure);
      saveIds.done(key);
      return savedSchema.parse(answer.data);
    },
    onSuccess: (saved) => {
      setTyped(saved.transfer_no ?? "");
      patchRow(row.id, () => ({ transfer_no: saved.transfer_no, transfer_no_repeats: saved.repeats }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });
  const unchanged = typed.trim() === (row.transfer_no ?? "");
  const repeats = transferRepeatLines(row.transfer_no_repeats, new Date(now), lang);
  const inputId = `transfer-${row.id}`;

  return (
    <section className="space-y-2" aria-label={t("Transfer number", "رقم التحويل")} data-testid="receipt-transfer-no">
      {canWrite ? (
        <label htmlFor={inputId} className={heading}>
          {t("Transfer no.", "رقم التحويل")}
        </label>
      ) : (
        <h3 className={heading}>{t("Transfer no.", "رقم التحويل")}</h3>
      )}
      {canWrite ? (
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={TRANSFER_NO_TYPED_MAX}
            autoComplete="off"
            spellCheck={false}
            placeholder={t("From the receipt", "من الوصل")}
            className="min-w-0 flex-1 rounded-xl bg-white/80 px-3 py-1.5 text-sm font-semibold tabular-nums ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
          />
          <button
            type="button"
            onClick={() => save.mutate(typed.trim())}
            disabled={unchanged || save.isPending}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-background disabled:opacity-40"
          >
            {save.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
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
          <span>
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
