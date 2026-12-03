"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { adminFetch } from "@/lib/admin-fetch";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { formatCount, formatIQD } from "@/lib/format";
import { failureOf, postJson } from "@/lib/send-json";
import { shopActionKey } from "@/lib/shop-actions";
import { canConfirmDelete, typedShopNumber, type ShopDeleted, type ShopDeletePreview } from "@/lib/shop-delete";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { ErrorLine, FieldInput, PanelFields, useStillDrawn, useWriteFailed } from "./action-ui";

type DeleteAnswer = ShopDeleted & { files: { removed: number; left: number } | null };

interface DeleteShopDialogProps {
  shopId: string;
  /** Names the shop in a refusal said after the dialog is gone. */
  shopName: string;
  open: boolean;
  onClose: () => void;
}

/**
 * Delete a shop for good (Ali, 3 Dec 2026, option A). The dialog says what
 * goes and what is kept, asks why, and waits for the shop number typed in
 * full. A shop that moved real money also needs "I know. Delete it anyway".
 * The press is the confirm. The database checks all of it again.
 */
export function DeleteShopDialog({ shopId, shopName, open, onClose }: DeleteShopDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const stillDrawn = useStillDrawn();
  const failed = useWriteFailed(shopId, `${shopName} was not deleted.`);
  const [why, setWhy] = useState("");
  const [typed, setTyped] = useState("");
  const [forced, setForced] = useState(false);

  const preview = useQuery<ShopDeletePreview>({
    queryKey: ["admin", "shop-delete-preview", shopId],
    queryFn: async () => {
      const res = await adminFetch(`/api/merchants/${shopId}/delete`);
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) throw failureOf(res.status, data, "Could not read what the delete takes.");
      return data as ShopDeletePreview;
    },
    enabled: open,
    // What goes is read fresh each time the dialog opens.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const remove = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: async () =>
      (await postJson(`/api/merchants/${shopId}/delete`, {
        confirm_number: typedShopNumber(typed),
        reason: why.trim(),
        force: forced,
      })) as DeleteAnswer,
    onSuccess: (answer) => {
      toast.success(deletedWords(answer));
      void queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
      // The shop's page has nothing left to show; staff who went elsewhere stay there.
      if (stillDrawn()) router.push("/merchants");
    },
    // The shop is read again: a lost answer may hide a delete that was done.
    onError: failed,
  });

  const close = (next: boolean) => {
    // The answer is always seen: the dialog stays while the delete runs.
    if (next || remove.isPending) return;
    setWhy("");
    setTyped("");
    setForced(false);
    remove.reset();
    onClose();
  };

  const facts = preview.data;
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="md:max-w-[520px]" hideCloseButton={remove.isPending}>
        {!facts ? (
          <>
            <DialogTitle className="text-[18px] font-bold text-foreground">Delete this shop for good?</DialogTitle>
            <DialogDescription className="sr-only">Reading what the delete takes</DialogDescription>
            {preview.isError && !facts ? (
              <LoadFailedLine
                what="what the delete takes"
                error={preview.error}
                onRetry={() => void preview.refetch()}
                retrying={preview.isFetching}
                className="mt-3"
              />
            ) : (
              <p className="mt-3 inline-flex items-center gap-2 text-[13px] text-foreground/70">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Counting what goes...
              </p>
            )}
          </>
        ) : (
          <PanelFields busy={remove.isPending}>
            <DialogTitle className="pr-8 text-[18px] font-bold text-foreground">
              Delete <span className="[unicode-bidi:plaintext]">{facts.shop.name ?? "this shop"}</span> #{facts.shop.number} for good?
            </DialogTitle>
            <DialogDescription className="mb-4 mt-1 text-[13px] font-semibold text-[var(--ink-red)]">
              This can&apos;t be undone.
            </DialogDescription>
            <StaleLine read={preview} what="what the delete takes" className="mb-3" />

            <div className="mb-3 rounded-xl border border-[var(--card-border)] px-3.5 py-3">
              <p className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-foreground/60">What goes</p>
              <div className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[13px] text-foreground">
                <Count n={facts.counts.orders} one="order" many="orders" />
                <Count n={facts.counts.products} one="product" many="products" />
                <Count n={facts.counts.customers} one="customer" many="customers" />
                <Count n={facts.counts.logins_go} one="login" many="logins" />
                <Count n={facts.counts.files} one="file" many="files" />
                <span>
                  <b className="tabular-nums">{formatIQD(facts.money.wallet_iqd)}</b> wallet
                </span>
              </div>
              {facts.counts.logins_stay > 0 && (
                <p className="mt-2 text-[13px] text-foreground/70">
                  {facts.counts.logins_stay === 1 ? "1 login stays" : `${formatCount(facts.counts.logins_stay)} logins stay`}:
                  another shop or the staff console uses {facts.counts.logins_stay === 1 ? "it" : "them"}.
                </p>
              )}
            </div>

            <p className="mb-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
              Kept: the staff log line and a short record (name, number, owner phone and email, money totals).
            </p>

            {facts.money_moved && (
              <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                <p>
                  Paid in <b className="tabular-nums">{formatIQD(facts.money.paid_in_iqd)}</b> · our fees{" "}
                  <b className="tabular-nums">{formatIQD(facts.money.fees_iqd)}</b> · wallet{" "}
                  <b className="tabular-nums">{formatIQD(facts.money.wallet_iqd)}</b>
                  {moneyExtras(facts.money)}.
                </p>
                <p className="mt-0.5">Past revenue and paying counts drop by this.</p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={forced}
                    onChange={(e) => setForced(e.target.checked)}
                    className="h-4 w-4 accent-amber-700"
                  />
                  I know. Delete it anyway.
                </label>
              </div>
            )}

            <p className="mb-1.5 text-[13px] font-semibold text-foreground">Why?</p>
            <StaffReasonInput value={why} onChange={setWhy} placeholder="Saved in the staff log" className="mb-3" />

            <label htmlFor="delete-shop-number" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Type the shop number to confirm
            </label>
            <FieldInput
              id="delete-shop-number"
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={String(facts.shop.number)}
              className="mb-3 tabular-nums tracking-wider"
            />

            <ErrorLine error={remove.error} />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => close(false)}
                className="rounded-lg px-3.5 py-2 text-[13px] font-semibold text-foreground hover:bg-foreground/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  remove.isPending ||
                  !canConfirmDelete({
                    typed,
                    shopNumber: facts.shop.number,
                    reasonOk: isStaffReason(why),
                    moneyMoved: facts.money_moved,
                    forced,
                  })
                }
                onClick={() => remove.mutate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                {remove.isPending ? "Deleting..." : "Delete for good"}
              </button>
            </div>
          </PanelFields>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Count({ n, one, many }: { n: number; one: string; many: string }): ReactNode {
  return (
    <span>
      <b className="tabular-nums">{formatCount(n)}</b> {n === 1 ? one : many}
    </span>
  );
}

/** Receipts and card payments, when there were any. */
function moneyExtras(money: ShopDeletePreview["money"]): string {
  const parts: string[] = [];
  if (money.receipts_approved > 0) {
    parts.push(money.receipts_approved === 1 ? "1 approved receipt" : `${formatCount(money.receipts_approved)} approved receipts`);
  }
  if (money.card_payments > 0) {
    parts.push(money.card_payments === 1 ? "1 card payment" : `${formatCount(money.card_payments)} card payments`);
  }
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}

/** The toast after the delete: what went, and files the hourly job still has to remove. */
export function deletedWords(answer: DeleteAnswer): string {
  const shop = `${answer.shop_name ?? "The shop"} #${answer.shop_number}`;
  if (answer.repeat) return `${shop} was already deleted.`;
  // Files not removed now are removed by the hourly job.
  if (answer.files === null) return `Deleted ${shop} for good. Its files go within the hour.`;
  return answer.files.left > 0
    ? `Deleted ${shop} for good. ${formatCount(answer.files.left)} files go within the hour.`
    : `Deleted ${shop} for good.`;
}
