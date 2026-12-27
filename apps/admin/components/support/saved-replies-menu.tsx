"use client";

import { useRef, useState } from "react";
import { ChevronUp, MessageSquareText, Pencil, Plus, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { matchesAllTokens, searchTokens } from "@scheniders/shared/arabic-search";
import { PartReadLine } from "@/components/shared/stale-line";
import { SkeletonRows } from "@/components/shared/kit";
import { SavedRepliesDialog } from "@/components/support/saved-replies-dialog";
import { useSavedReplies } from "@/hooks/use-saved-replies";
import { fillSavedReply, type SavedReplyFill } from "@/lib/support";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface SavedRepliesMenuProps {
  /** What {name}, {shop} and {order} become in this conversation. */
  fill: SavedReplyFill;
  /** The pressed reply's words, filled in. */
  onPick: (filled: string) => void;
  /** The menu closed after a press: the reply box may take the cursor. */
  onPicked: () => void;
}

/**
 * The team's saved replies in one menu beside Send: search by any word of the
 * name or the text, press one, and it lands in the reply box. Each shows the
 * words the merchant would get. The list itself is changed from the menu's foot.
 */
export function SavedRepliesMenu({ fill, onPick, onPicked }: SavedRepliesMenuProps) {
  const t = useT();
  const lang = useConsoleLang();
  const read = useSavedReplies();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const picked = useRef(false);

  const replies = read.data ?? [];
  const words = searchTokens(query);
  const found = replies.filter((reply) => matchesAllTokens(`${reply.title} ${reply.body}`, words));

  const change = (next: boolean) => {
    if (next) setQuery("");
    setOpen(next);
  };
  const edit = () => {
    setOpen(false);
    setEditing(true);
  };

  return (
    <>
      <Popover open={open} onOpenChange={change}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--card-border)] px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/5 data-[state=open]:bg-foreground/[0.06]"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            {t("Replies", "الردود")}
            <ChevronUp className="h-3.5 w-3.5 text-foreground/70" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          lang={lang}
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={16}
          aria-label={t("Saved replies", "الردود المحفوظة")}
          onCloseAutoFocus={(event) => {
            if (!picked.current) return;
            picked.current = false;
            // Back to the box the reply landed in, not to the button.
            event.preventDefault();
            onPicked();
          }}
          className={cn(
            "flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-[26rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border-[var(--card-border)] bg-[var(--card-bg)] shadow-xl",
            // The menu stands on the button, so a list that shrinks with each letter would pull the search box down.
            replies.length > 4 && "h-[26rem]",
          )}
        >
          <label className="flex items-center gap-2 border-b border-[var(--card-border)] px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-foreground/70" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search the saved replies", "دوّر بالردود المحفوظة")}
              aria-label={t("Search the saved replies", "دوّر بالردود المحفوظة")}
              autoComplete="off"
              className="name-dir min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground/60"
            />
          </label>
          <PartReadLine read={read} what={t("the saved replies", "الردود المحفوظة")} kept="list" className="px-3.5 py-2.5" />

          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {read.isLoading ? (
              <SkeletonRows count={4} row="h-11" className="p-1" />
            ) : found.length > 0 ? (
              <ul>
                {found.map((reply) => {
                  const filled = fillSavedReply(reply.body, fill);
                  return (
                    <li key={reply.id}>
                      <button
                        type="button"
                        onClick={() => {
                          picked.current = true;
                          onPick(filled);
                          setOpen(false);
                        }}
                        className="flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5"
                      >
                        <span className="name-dir w-full truncate text-sm font-semibold text-foreground" title={reply.title}>
                          {reply.title}
                        </span>
                        <span className="name-dir line-clamp-2 w-full break-words text-[13px] leading-snug text-foreground/70" title={filled}>
                          {filled}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : read.data ? (
              <div className="flex flex-col items-center gap-1 px-4 py-7 text-center text-[13px] text-foreground/70">
                <p className="name-dir max-w-full break-words text-sm font-semibold text-foreground">
                  {replies.length === 0
                    ? t("No saved replies yet", "ماكو ردود محفوظة بعد")
                    : t(`No reply has "${query.trim()}"`, `ماكو رد بيه «${query.trim()}»`)}
                </p>
                <p>
                  {replies.length === 0
                    ? t("Write one once, and the whole team can press it here.", "اكتب واحد مرة وحدة، وكل الفريق يكدر يضغط عليه من هنا.")
                    : t("Try another word from its name or its text.", "جرّب كلمة ثانية من اسمه أو من نصه.")}
                </p>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={edit}
            className="flex items-center gap-2 border-t border-[var(--card-border)] px-4 py-2.5 text-left text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            {read.data?.length === 0 ? <Plus className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            {read.data?.length === 0 ? t("Add a saved reply", "ضيف رد محفوظ") : t("Edit replies", "عدّل الردود")}
          </button>
        </PopoverContent>
      </Popover>
      <SavedRepliesDialog open={editing} onOpenChange={setEditing} />
    </>
  );
}
