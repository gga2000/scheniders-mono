"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StickyNote, Send, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { cn } from "@/lib/utils";
import { MentionTextarea } from "@/components/shared/mention-textarea";
import { formatWhen } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { okOrLoadFailure } from "@/lib/load-failure";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { SAVED_ONCE_UNSURE } from "@/lib/answer-lost";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { adminFetch } from "@/lib/admin-fetch";
import { useLeaveGuard } from "@/hooks/use-leave-guard";

interface QuickNotePopoverProps {
  merchantId: string;
}

export function QuickNotePopover({ merchantId }: QuickNotePopoverProps) {
  const [open, setOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const t = useT();
  const lang = useConsoleLang();
  // A note being written survives an ended sign-in's reload: leaving asks
  // first. Closing the box keeps the draft, so the guard follows the draft,
  // not the box: closed, leaving asked nothing (round 18).
  useLeaveGuard(noteText.trim() !== "");
  const queryClient = useQueryClient();
  // A note carries its ask's id: Save pressed again after a lost answer saves it once.
  const saveOnce = useSaveOnce();

  // Fetch latest notes
  const notesRead = useQuery<
    Array<{ id: string; content: string; created_at: string; is_pinned: boolean }>
  >({
    queryKey: ["admin", "merchant-notes", merchantId],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/merchants/${merchantId}/notes?limit=3`), t("the notes", "الملاحظات"));
      const data = await res.json();
      return data.notes ?? [];
    },
    enabled: open,
    staleTime: 30_000,
  });
  const notes = notesRead.data;

  const addNote = useMutation({
    // A refused save keeps the typed note and says why, in the server's words.
    mutationFn: (content: string) =>
      saveOnce(`/api/merchants/${merchantId}/notes`, { content },
        t(
          SAVED_ONCE_UNSURE,
          "ما وصلنا جواب، فممكن انحفظت. إذا تضغط مرة ثانية بنفس الكلام تنحفظ مرة وحدة بس.",
        ),
        t("Could not save the note.", "ما كدرنا نحفظ الملاحظة. جرّب مرة ثانية."),
      ),
    onSuccess: () => {
      setNoteText("");
      queryClient.invalidateQueries({ queryKey: ["admin", "merchant-notes", merchantId] });
      queryClient.invalidateQueries({ queryKey: ["admin", "merchant", merchantId] });
    },
  });

  const handleSubmit = () => {
    if (!noteText.trim() || addNote.isPending) return;
    addNote.mutate(noteText.trim());
  };

  const noteCount = notes?.length ?? 0;

  return (
    // Drawn over the page (round 17, Craft new 6): inside the card it opened
    // to the left and, on the first card at 1280, ran under the menu.
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "p-1 rounded-md transition-colors relative",
            open
              ? "text-foreground/70 bg-foreground/5"
              : "text-foreground/70 hover:text-foreground/70 hover:bg-foreground/5"
          )}
          title={t("Quick note", "ملاحظة سريعة")}
          aria-label={t("Quick note", "ملاحظة سريعة")}
        >
          <StickyNote className="w-4 h-4" />
          {noteCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 leading-none rounded-full bg-foreground text-background text-xs font-bold flex items-center justify-center">
              {noteCount}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        lang={lang}
        side="top"
        align="start"
        collisionPadding={16}
        sideOffset={6}
        aria-label={t("Quick note", "ملاحظة سريعة")}
        onClick={(e) => e.stopPropagation()}
        // Escape in the @ list closes the list only, not the note.
        onEscapeKeyDown={(e) => {
          if (e.target instanceof Element && e.target.closest("[data-mention-list=open]")) e.preventDefault();
        }}
        className="w-64 p-0 rounded-xl border-[var(--card-border)] bg-[var(--card-bg)] shadow-xl"
      >
        {/* Input area */}
        <div className="p-3 border-b border-[var(--card-border)]">
          <div className="flex gap-2">
            <MentionTextarea
              value={noteText}
              onChange={setNoteText}
              onSubmit={handleSubmit}
              placeholder={t("Add a quick note... @ to mention", "ضيف ملاحظة سريعة... @ حتى تأشّر على أحد")}
              rows={2}
              className="placeholder:text-foreground/60"
              autoFocus={open}
            />
            <button
              type="button"
              onClick={handleSubmit}
              title={t("Send note", "دز الملاحظة")}
              aria-label={t("Send note", "دز الملاحظة")}
              disabled={!noteText.trim() || addNote.isPending}
              className="self-end p-2 rounded-lg bg-foreground text-background hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition-all shrink-0"
            >
              {addNote.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          {addNote.isError && (
            <p role="alert" className="mt-1.5 text-xs text-[var(--ink-red)]">
              {t("Not saved.", "ما انحفظت.")} {addNote.error.message}
            </p>
          )}
        </div>

        {/* Recent notes. A failed refresh keeps the notes shown, under this line. */}
        <StaleLine read={notesRead} what={t("the notes", "الملاحظات")} kept="list" className="px-3 py-2 text-xs" />
        {notesRead.isError && !notes ? (
          <LoadFailedLine
            className="justify-center px-3 py-4 text-xs"
            what={t("the notes", "الملاحظات")}
            error={notesRead.error}
            onRetry={() => void notesRead.refetch()}
            retrying={notesRead.isFetching}
          />
        ) : notes && notes.length > 0 ? (
          <div className="max-h-40 overflow-y-auto">
            {notes.map((note) => (
              <div
                key={note.id}
                className="px-3 py-2 border-b border-[var(--card-border)] last:border-0"
              >
                <p className="name-dir text-xs text-foreground line-clamp-2">{note.content}</p>
                <span className="text-xs text-foreground/70 mt-0.5 block">
                  {formatWhen(note.created_at, new Date(), lang)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-4 text-center text-xs text-foreground/70">
            {t("No notes yet", "ماكو ملاحظات بعد")}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
