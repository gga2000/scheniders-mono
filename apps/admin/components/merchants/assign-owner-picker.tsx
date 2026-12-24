"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { adminFetch } from "@/lib/admin-fetch";
import { ANSWER_LOST_SHOPS, ANSWER_LOST_SHOPS_AR, AnswerLost } from "@/lib/answer-lost";
import { useConsoleLang } from "@/lib/console-lang";
import { failureOf, sendJson } from "@/lib/send-json";
import { tooManyShops } from "@/lib/bulk-not-done";
import { ownedWords, ownerChoicesAnswerSchema, ownerDoneWords, type OwnerChoice } from "@/lib/support-owners";

interface AssignOwnerPickerProps {
  selectedIds: string[];
  onClose: () => void;
  /** The step went through: the page drops its ticks. */
  onSuccess: () => void;
}

const OWNERS_KEY = ["admin", "support", "owners"] as const;

async function readOwners(): Promise<OwnerChoice[]> {
  const res = await adminFetch("/api/support/owner/bulk");
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw failureOf(res.status, body, "Failed to load the support team");
  const parsed = ownerChoicesAnswerSchema.safeParse(body);
  if (!parsed.success) throw new Error("Failed to load the support team");
  return parsed.data.staff;
}

/**
 * "Assign owner" from the bulk bar: a small list just above the bar of the
 * people who can own shops, each with how many they own now.
 * One press sets the owner for every ticked shop (the support desk's owner).
 */
export function AssignOwnerPicker({ selectedIds, onClose, onSuccess }: AssignOwnerPickerProps) {
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const queryClient = useQueryClient();
  const owners = useQuery({ queryKey: OWNERS_KEY, queryFn: readOwners, staleTime: 60_000 });

  const mutation = useMutation({
    mutationFn: async (adminId: string) => {
      const answer = await sendJson("/api/support/owner/bulk", { tenantIds: selectedIds, adminId });
      if (!answer.ok) throw failureOf(answer.status, answer.data, "Failed to set the owner");
      return selectedIds.length;
    },
    onSuccess: (count) => {
      // Merchants and Subscriptions (both under ["admin", "merchants"]) show the owner; so does the support desk.
      queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "support"] });
      toast.success(ownerDoneWords(count, lang));
      onSuccess();
      onClose();
    },
    onError: (err: Error) => {
      // A lost answer may hide a write that went through: read the lists again.
      if (err instanceof AnswerLost) {
        queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
        queryClient.invalidateQueries({ queryKey: ["admin", "support"] });
        toast.error(ar ? `عيّن المسؤول: ${ANSWER_LOST_SHOPS_AR}` : `Assign owner: ${ANSWER_LOST_SHOPS}`);
        return;
      }
      toast.error(ar ? `ما انعيّن المسؤول. ${err.message}` : `Owner not set. ${err.message}`);
    },
  });

  const tooMany = tooManyShops(selectedIds.length, lang);
  const busy = mutation.isPending;
  const blocked = busy || tooMany !== null || selectedIds.length === 0;

  function close() {
    if (!busy) onClose();
  }

  return (
    <>
      {/* Click outside closes, except while the write runs, so its answer is seen. */}
      <div className="fixed inset-0 z-40" aria-hidden="true" onClick={close} />
      <div
        role="dialog"
        aria-label={ar ? "عيّن المسؤول" : "Assign owner"}
        className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl p-2"
      >
        <div className="flex items-center justify-between px-2 pt-1 pb-2">
          <p className="text-xs font-semibold text-foreground/70">
            {ar ? `المسؤول عن ${ownedWords(selectedIds.length, lang)}` : `Owner for ${ownedWords(selectedIds.length)}`}
          </p>
          <button
            onClick={close}
            disabled={busy}
            aria-label={ar ? "سدّ" : "Close"}
            className="p-1 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {tooMany && <p role="status" className="px-2 pb-2 text-xs text-[var(--ink-red)]">{tooMany}</p>}

        {owners.isLoading && (
          <div className="flex items-center gap-2 px-2 py-3 text-xs text-foreground/70">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {ar ? "دا نحمّل الفريق…" : "Loading the team..."}
          </div>
        )}

        {owners.isError && (
          <div className="px-2 py-2 text-xs text-[var(--ink-red)] space-y-1.5">
            <p>{owners.error.message}</p>
            <button
              onClick={() => owners.refetch()}
              className="font-semibold underline underline-offset-2 hover:text-foreground"
            >
              {ar ? "جرّب مرة ثانية" : "Try again"}
            </button>
          </div>
        )}

        {owners.data && (
          <ul className="space-y-0.5">
            {owners.data.length === 0 && (
              <li className="px-2 py-2 text-xs text-foreground/70">{ar ? "ماكو موظفين دعم فعّالين." : "No active support staff."}</li>
            )}
            {owners.data.map((person) => (
              <li key={person.id}>
                <button
                  onClick={() => mutation.mutate(person.id)}
                  disabled={blocked}
                  className="w-full flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-left text-sm text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="name-dir truncate" title={person.name}>
                    {person.name}
                  </span>
                  <span className="ml-auto shrink-0 text-xs font-semibold tabular-nums text-foreground/70">
                    {ownedWords(person.shops, lang)}
                  </span>
                  {busy && mutation.variables === person.id && (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="px-2 pt-2 pb-1 text-xs text-foreground/70">
          {ar ? "نفس المسؤول اللي بمكتب الدعم. ينسجل بالنشاطات." : "Same owner as the support desk. Logged in Activity."}
        </p>
      </div>
    </>
  );
}
