"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useTopupRowPatch } from "@/hooks/use-topup-row-patch";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { failureOf, sendJson } from "@/lib/send-json";
import { TOPUP_QUEUE_KEY, transferRefusalWords, transferRepeatSchema, type TopupQueueItem } from "@/lib/topup-queue";

const savedSchema = z.object({ transfer_no: z.string().nullable(), repeats: z.array(transferRepeatSchema) });

/** Saving the same number again changes nothing, so a lost answer may just be pressed again. */
const SAVE_UNSURE = "No answer came back, so the number may have been saved. Pressing again is safe.";
const SAVE_UNSURE_AR = "ما رجع جواب، فيمكن الرقم انحفظ. اضغط مرة ثانية، ماكو ضرر.";

/**
 * One receipt's transfer number: what its box holds, whether that is saved,
 * and saving it. The database holds a saved number against every shop's
 * receipts, so the box and the Add button share this: a number typed and not
 * saved is saved before any money is added.
 */
export function useTransferNumber(row: TopupQueueItem) {
  const t = useT();
  const lang = useConsoleLang();
  const unsure = t(SAVE_UNSURE, SAVE_UNSURE_AR);
  const queryClient = useQueryClient();
  const patchRow = useTopupRowPatch();
  // Null until someone types, so a number saved meanwhile (a colleague's, or the reader's) shows by itself.
  const [typed, setTyped] = useState<string | null>(null);
  const number = typed ?? row.transfer_no ?? "";
  const saving = useMutation({
    mutationFn: async (transferNo: string) => {
      const answer = await sendJson(`/api/wallet-topup-requests/${row.id}/transfer-number`, { transfer_no: transferNo }, "POST", unsure);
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
  return {
    number,
    type: (value: string) => setTyped(value),
    unsaved: number.trim() !== (row.transfer_no ?? ""),
    saving: saving.isPending,
    error: saving.error ? transferRefusalWords(saving.error.message, lang) : null,
    /** `then` runs once it is saved, with the row already holding what the database found. */
    save: (then?: () => void) => saving.mutate(number.trim(), { onSuccess: then }),
  };
}
export type TransferNumber = ReturnType<typeof useTransferNumber>;
