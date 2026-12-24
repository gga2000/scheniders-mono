"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FocusReturnContent } from "@scheniders/ui/focus-return";
import { Loader2, MessageSquareText, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAddSavedReply, useChangeSavedReply, useRemoveSavedReply, useSavedReplies } from "@/hooks/use-saved-replies";
import type { SupportSavedReply } from "@/lib/support";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface Draft {
  id: string | null;
  title: string;
  body: string;
  position: string;
}

const EMPTY: Draft = { id: null, title: "", body: "", position: "" };

const input =
  "w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-foreground/20";

/** The whole team shares one list. Anyone who answers support can change it. */
export function SavedRepliesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const replies = useSavedReplies();
  const add = useAddSavedReply();
  const change = useChangeSavedReply();
  const remove = useRemoveSavedReply();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The reply as the form opened with it, so only a change counts as typing.
  const [opened, setOpened] = useState<Draft>(EMPTY);
  const begin = (start: Draft) => {
    setOpened(start);
    setDraft(start);
  };
  // A saved reply being written or changed survives an ended sign-in's reload:
  // leaving asks first.
  useLeaveGuard(
    open &&
      draft !== null &&
      (draft.title !== opened.title || draft.body !== opened.body || draft.position !== opened.position),
  );
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const saving = add.isPending || change.isPending;

  const edit = (reply: SupportSavedReply) => {
    setConfirmDelete(null);
    begin({ id: reply.id, title: reply.title, body: reply.body, position: String(reply.position) });
  };

  const save = () => {
    if (!draft || saving) return;
    const position = draft.position.trim() === "" ? undefined : Number(draft.position);
    const payload = { title: draft.title, body: draft.body, position };
    const done = {
      onSuccess: () => {
        setDraft(null);
        toast.success(t("Saved reply kept", "الرد انحفظ"));
      },
      onError: (error: Error) => toast.error(error.message),
    };
    if (draft.id) change.mutate({ id: draft.id, ...payload }, done);
    else add.mutate(payload, done);
  };

  const drop = (reply: SupportSavedReply) => {
    if (confirmDelete !== reply.id) {
      setConfirmDelete(reply.id);
      return;
    }
    remove.mutate(reply.id, {
      onSuccess: () => {
        setConfirmDelete(null);
        if (draft?.id === reply.id) setDraft(null);
        toast.success(t(`"${reply.title}" removed`, `«${reply.title}» انشال`));
      },
      onError: (error) => toast.error(error.message),
    });
  };

  const titleOk = draft !== null && draft.title.trim().length > 0 && draft.title.trim().length <= 40;
  const bodyOk = draft !== null && draft.body.trim().length > 0 && draft.body.trim().length <= 2000;
  const positionOk = draft !== null && (draft.position.trim() === "" || /^\d{1,6}$/.test(draft.position.trim()));

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setDraft(null);
          setConfirmDelete(null);
        }
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        {/* A portal leaves the page's wrapper, so the pop-up carries its language itself. */}
        <FocusReturnContent lang={lang} className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[calc(100vw-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--background)] shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--card-border)] px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-bold text-foreground">{t("Saved replies", "الردود المحفوظة")}</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-foreground-muted">
                {t(
                  "One list for the whole team. {name}, {shop} and {order} fill in from the conversation.",
                  "قائمة وحدة لكل الفريق. {name} و {shop} و {order} تنملي من المحادثة.",
                )}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={t("Close", "سكّر")}
              className="rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {replies.isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-foreground/70" />
              </div>
            ) : replies.isError && !replies.data ? (
              <LoadError
                what={t("the saved replies", "الردود المحفوظة")}
                shows="list"
                onRetry={() => void replies.refetch()}
                retrying={replies.isFetching}
                error={replies.error}
                compact
              />
            ) : (
              <>
              <StaleLine read={replies} what={t("the saved replies", "الردود المحفوظة")} kept="list" className="mb-2" />
              <ul className="space-y-2">
                {(replies.data ?? []).map((reply) => (
                  <li
                    key={reply.id}
                    className="flex items-start gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">
                        {reply.title}
                        <span className="ml-2 text-xs font-medium text-foreground/70">
                          {t("order", "الترتيب")} {reply.position}
                        </span>
                      </p>
                      <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground/70">
                        {reply.body}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => edit(reply)}
                        aria-label={t(`Edit ${reply.title}`, `عدّل ${reply.title}`)}
                        className="rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => drop(reply)}
                        disabled={remove.isPending}
                        aria-label={
                          confirmDelete === reply.id
                            ? t(`Confirm remove ${reply.title}`, `أكّد شيل ${reply.title}`)
                            : t(`Remove ${reply.title}`, `شيل ${reply.title}`)
                        }
                        className={
                          confirmDelete === reply.id
                            ? "inline-flex items-center gap-1 rounded-lg bg-red-700 px-2 py-1 text-xs font-semibold text-white"
                            : "rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-red-100 hover:text-red-700"
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                        {confirmDelete === reply.id && t("Remove", "شيل")}
                      </button>
                    </div>
                  </li>
                ))}
                {replies.data?.length === 0 && (
                  <li className="flex flex-col items-center gap-2 py-6 text-sm text-foreground-muted">
                    <MessageSquareText className="h-5 w-5" />
                    {t("No saved replies yet.", "ماكو ردود محفوظة بعد.")}
                  </li>
                )}
              </ul>
              </>
            )}
          </div>

          <div className="border-t border-[var(--card-border)] px-5 py-4">
            {draft ? (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                    maxLength={40}
                    placeholder={t("Button name, e.g. Ask order number", "اسم الزر، مثلاً اسأل رقم الطلب")}
                    aria-label={t("Button name", "اسم الزر")}
                    className={input}
                  />
                  <input
                    value={draft.position}
                    onChange={(event) => setDraft({ ...draft, position: event.target.value })}
                    inputMode="numeric"
                    placeholder={t("Order", "الترتيب")}
                    aria-label={t("Order in the list (smaller shows first)", "الترتيب بالقائمة (الأصغر يطلع أول)")}
                    title={t("Smaller shows first", "الأصغر يطلع أول")}
                    className={`${input} w-24 shrink-0`}
                  />
                </div>
                <textarea
                  dir="auto"
                  value={draft.body}
                  onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                  rows={3}
                  maxLength={2000}
                  placeholder={t("The text the merchant gets, in Arabic", "النص اللي يوصل للتاجر، بالعربي")}
                  aria-label={t("Reply text", "نص الرد")}
                  className={`${input} resize-none`}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-foreground/70 transition-colors hover:bg-foreground/5"
                  >
                    {t("Cancel", "إلغاء")}
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={!titleOk || !bodyOk || !positionOk || saving}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-fg)] transition-opacity disabled:opacity-40"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {draft.id ? t("Save changes", "احفظ التغييرات") : t("Add reply", "ضيف رد")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(null);
                  begin(EMPTY);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("New saved reply", "رد محفوظ جديد")}
              </button>
            )}
          </div>
        </FocusReturnContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
