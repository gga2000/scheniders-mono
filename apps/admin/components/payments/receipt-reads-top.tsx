"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useT } from "@/lib/console-lang";
import type { ReaderMode, ReceiptReads, SecondLook } from "@/lib/receipt-reads";
import { sendStep } from "@/lib/send-json";
import { TOPUP_QUEUE_KEY } from "@/lib/topup-queue";
import { ReceiptReaderSwitch } from "./receipt-reader-switch";
import { ReceiptSecondLook } from "./receipt-second-look";

/** Above the waiting receipts: Ali's switch, and the ones added by themselves that a person has not looked at. */
export function ReceiptReadsTop({ reads, canSwitch, now }: { reads: ReceiptReads; canSwitch: boolean; now: number }) {
  const t = useT();
  const queryClient = useQueryClient();
  const lost = t("The answer was lost. Reload the page to see if it was saved.", "ضاع الجواب. حدّث الصفحة وشوف انحفظ لو لا.");
  const failed = t("Not saved.", "ما انحفظ.");
  const settled = {
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY }),
  };
  const change = useMutation({ mutationFn: (mode: ReaderMode) => sendStep("/api/receipt-reads", { mode }, "PUT", lost, failed), ...settled });
  const look = useMutation({
    mutationFn: ({ id, look: answer }: { id: string; look: SecondLook }) => sendStep(`/api/receipt-reads/${id}`, answer, "POST", lost, failed),
    onSuccess: (_answer, { look: answer }) => {
      toast.success(answer.ok ? t("Checked.", "انفحص.") : t("Money taken back. The shop was told why.", "رجعت الفلوس، والمتجر عرف السبب."));
    },
    ...settled,
  });
  const waiting = reads.reads.filter((read) => read.credited_at !== null);
  return (
    <>
      {canSwitch && <ReceiptReaderSwitch reads={reads} onChange={(mode) => change.mutate(mode)} />}
      {waiting.length > 0 && (
        <section aria-label={t("Look at these again", "شوف هاي مرة ثانية")} className="grid grid-cols-1 gap-3">
          <h2 className="text-[15px] font-semibold text-foreground">
            {t("Added by themselves. Find each one in the Qi or Zain Cash app", "انضافت وحدها. دوّر كل وحدة بتطبيق Qi أو Zain Cash")}
          </h2>
          {waiting.map((read) => (
            <ReceiptSecondLook
              key={read.id}
              read={read}
              now={now}
              saving={look.isPending && look.variables.id === read.id}
              onLook={(answer) => look.mutate({ id: read.id, look: answer })}
            />
          ))}
        </section>
      )}
    </>
  );
}
