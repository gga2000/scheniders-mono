"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, StickyNote } from "lucide-react";
import { z } from "zod";
import { formatWhen } from "@/lib/format";
import { SAVED_ONCE_UNSURE, SAVED_ONCE_UNSURE_AR } from "@/lib/answer-lost";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { TOPUP_NOTE_MAX, TOPUP_QUEUE_KEY, topupNoteSchema, type TopupQueueItem } from "@/lib/topup-queue";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useTopupRowPatch } from "@/hooks/use-topup-row-patch";

const noteAnswerSchema = z.object({ note: topupNoteSchema });

/**
 * The team's notes on a receipt (money desk q3): who wrote each, when, and
 * what. The shop never sees them. A note carries its press's id, so Add note
 * pressed again after a lost answer saves it once.
 */
export function ReceiptNotes({ row, canWrite, now }: { row: TopupQueueItem; canWrite: boolean; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const queryClient = useQueryClient();
  const patchRow = useTopupRowPatch();
  const saveOnce = useSaveOnce();
  const [text, setText] = useState("");
  // A note being written survives a reload of an ended sign-in: leaving asks first.
  useLeaveGuard(text.trim() !== "");
  const add = useMutation({
    mutationFn: async (body: string) =>
      noteAnswerSchema.parse(
        await saveOnce<unknown>(`/api/wallet-topup-requests/${row.id}/notes`,
          { body },
          t(SAVED_ONCE_UNSURE, SAVED_ONCE_UNSURE_AR),
          t("Could not save the note.", "ما كدرنا نحفظ الملاحظة."),
        ),
      ).note,
    onSuccess: (note) => {
      setText("");
      patchRow(row.id, (current) => ({
        notes: current.notes.some((kept) => kept.id === note.id) ? current.notes : [...current.notes, note],
      }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });
  const words = text.trim();
  const submit = () => {
    if (words && !add.isPending) add.mutate(words);
  };

  return (
    <section className="space-y-2" aria-label={t("Team notes", "ملاحظات الفريق")} data-testid="receipt-notes">
      <h3 className={`flex items-center gap-1 text-xs font-semibold text-foreground/70 ${ar ? "tracking-normal" : "uppercase tracking-wide"}`}>
        <StickyNote className="h-3 w-3" />
        {t("Team notes", "ملاحظات الفريق")}
      </h3>
      {row.notes.length === 0 ? (
        <p className="text-xs text-foreground/70">{t("No notes yet. The shop never sees them.", "ماكو ملاحظات بعد. المتجر ما يشوفها أبد.")}</p>
      ) : (
        <ul className="space-y-1.5">
          {row.notes.map((note) => (
            <li key={note.id}>
              <p className="text-xs text-foreground/70">
                <bdi className="font-semibold text-foreground">{note.admin_name}</bdi> · {formatWhen(note.created_at, new Date(now), lang)}
              </p>
              <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-foreground">
                {note.body}
              </p>
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <div className="flex items-end gap-1.5">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={TOPUP_NOTE_MAX}
            dir="auto"
            placeholder={t("Add a note for the team", "اكتب ملاحظة للفريق")}
            aria-label={t("Add a note for the team", "اكتب ملاحظة للفريق")}
            className="min-w-0 flex-1 resize-none rounded-xl bg-white/80 px-3 py-1.5 text-sm ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
          />
          <button
            type="button"
            onClick={submit}
            disabled={!words || add.isPending}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-background disabled:opacity-40"
          >
            {add.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
            {t("Add note", "ضيف ملاحظة")}
          </button>
        </div>
      )}
      {add.isError && <p className="text-xs text-[var(--ink-red)]">{add.error.message}</p>}
    </section>
  );
}
