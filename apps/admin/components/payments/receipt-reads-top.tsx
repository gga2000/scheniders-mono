"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useT } from "@/lib/console-lang";
import { SECOND_LOOKS_MAX, type ReaderMode, type ReceiptReads } from "@/lib/receipt-reads";
import { sendStep } from "@/lib/send-json";
import { TOPUP_QUEUE_KEY } from "@/lib/topup-queue";
import { ReceiptReaderSwitch } from "./receipt-reader-switch";

/** Above the receipts: Ali's switch, and a line when too many wait for a second look for more to be added by themselves. */
export function ReceiptReadsTop({ reads, canSwitch }: { reads: ReceiptReads; canSwitch: boolean }) {
  const t = useT();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (mode: ReaderMode) =>
      sendStep(
        "/api/receipt-reads",
        { mode },
        "PUT",
        t("The answer was lost. Reload the page to see if it was saved.", "ضاع الجواب. حدّث الصفحة وشوف انحفظ لو لا."),
        t("Not saved.", "ما انحفظ."),
      ),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY }),
  });
  return (
    <>
      {canSwitch && <ReceiptReaderSwitch reads={reads} onChange={(mode) => change.mutate(mode)} />}
      {reads.mode === "credit" && reads.full && (
        <p className="flex items-start gap-2 rounded-2xl bg-amber-500/12 px-4 py-3 text-[13px] font-medium text-[var(--ink-amber)]" data-testid="second-looks-full">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="name-dir">
            {t(
              `${SECOND_LOOKS_MAX} receipts wait for a second look, so nothing more is added automatically until some are checked.`,
              `${SECOND_LOOKS_MAX} وصل ينتظر نظرة ثانية، فما ينضاف شي وحده لحد ما تنفحص.`,
            )}
          </span>
        </p>
      )}
    </>
  );
}
