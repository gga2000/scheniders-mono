"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useT } from "@/lib/console-lang";
import type { SecondLook } from "@/lib/receipt-reads";
import { sendStep } from "@/lib/send-json";
import { TOPUP_QUEUE_KEY } from "@/lib/topup-queue";

/** A person's answer about a receipt that was added by itself: it is fine, or its money goes back with a reason. */
export function useSecondLook(onDecided: (id: string) => Promise<void>) {
  const t = useT();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, look }: { id: string; look: SecondLook }) =>
      sendStep(
        `/api/receipt-reads/${id}`,
        look,
        "POST",
        t("The answer was lost. Reload the page to see if it was saved.", "ضاع الجواب. حدّث الصفحة وشوف انحفظ لو لا."),
        t("Not saved.", "ما انحفظ."),
      ),
    onSuccess: async (_answer, { id, look }) => {
      toast.success(look.ok ? t("Checked.", "انفحص.") : t("Money taken back. The shop was told why.", "انسحبت الفلوس، والمتجر عرف السبب."));
      await onDecided(id);
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY }),
  });
}
