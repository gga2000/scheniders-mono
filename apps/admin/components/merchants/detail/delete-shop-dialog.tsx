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
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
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
  const t = useT();
  const lang = useConsoleLang();
  const router = useRouter();
  const queryClient = useQueryClient();
  const stillDrawn = useStillDrawn();
  const failed = useWriteFailed(shopId, t(`${shopName} was not deleted.`, `${shopName} ما انحذف.`));
  const [why, setWhy] = useState("");
  const [typed, setTyped] = useState("");
  const [forced, setForced] = useState(false);

  const preview = useQuery<ShopDeletePreview>({
    queryKey: ["admin", "shop-delete-preview", shopId],
    queryFn: async () => {
      const res = await adminFetch(`/api/merchants/${shopId}/delete`);
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        throw failureOf(res.status, data, t("Could not read what the delete takes.", "ما كدرنا نقرا شنو ينحذف، جرّب مرة ثانية."));
      }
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
      toast.success(deletedWords(answer, lang));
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
      <DialogContent lang={lang} className="md:max-w-[520px]" hideCloseButton={remove.isPending}>
        {!facts ? (
          <>
            <DialogTitle className="text-[18px] font-bold text-foreground">
              {t("Delete this shop for good?", "تحذف هذا المتجر نهائياً؟")}
            </DialogTitle>
            <DialogDescription className="sr-only">{t("Reading what the delete takes", "دا نقرا شنو ينحذف")}</DialogDescription>
            {preview.isError && !facts ? (
              <LoadFailedLine
                what={t("what the delete takes", "شنو ينحذف")}
                error={preview.error}
                onRetry={() => void preview.refetch()}
                retrying={preview.isFetching}
                className="mt-3"
              />
            ) : (
              <p className="mt-3 inline-flex items-center gap-2 text-[13px] text-foreground/70">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {t("Counting what goes...", "دا نحسب شنو ينحذف…")}
              </p>
            )}
          </>
        ) : (
          <PanelFields busy={remove.isPending}>
            <DialogTitle className="pr-8 text-[18px] font-bold text-foreground">
              {lang === "ar" ? (
                <>
                  تحذف <span className="[unicode-bidi:plaintext]">{facts.shop.name ?? "هذا المتجر"}</span> #{facts.shop.number} نهائياً؟
                </>
              ) : (
                <>
                  Delete <span className="[unicode-bidi:plaintext]">{facts.shop.name ?? "this shop"}</span> #{facts.shop.number} for good?
                </>
              )}
            </DialogTitle>
            <DialogDescription className="mb-4 mt-1 text-[13px] font-semibold text-[var(--ink-red)]">
              {t("This can't be undone.", "ما تكدر ترجعه بعدين.")}
            </DialogDescription>
            <StaleLine read={preview} what={t("what the delete takes", "شنو ينحذف")} className="mb-3" />

            <div className="mb-3 rounded-xl border border-[var(--card-border)] px-3.5 py-3">
              <p className={cn("mb-2 text-[13px] font-semibold uppercase tracking-wide text-foreground/60", lang === "ar" && "tracking-normal")}>
                {t("What goes", "شنو ينحذف")}
              </p>
              <div className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[13px] text-foreground">
                <Count n={facts.counts.orders} one={t("order", "طلب")} many={t("orders", "طلبات")} lang={lang} />
                <Count n={facts.counts.products} one={t("product", "منتج")} many={t("products", "منتجات")} lang={lang} />
                <Count n={facts.counts.customers} one={t("customer", "زبون")} many={t("customers", "زباين")} lang={lang} />
                <Count n={facts.counts.logins_go} one={t("login", "حساب")} many={t("logins", "حسابات")} lang={lang} />
                <Count n={facts.counts.files} one={t("file", "ملف")} many={t("files", "ملفات")} lang={lang} />
                <span>
                  <b className="tabular-nums">{formatIQD(facts.money.wallet_iqd)}</b> {t("wallet", "بالمحفظة")}
                </span>
              </div>
              {facts.counts.logins_stay > 0 && (
                <p className="mt-2 text-[13px] text-foreground/70">
                  {lang === "ar" ? (
                    loginsStayAr(facts.counts.logins_stay)
                  ) : (
                    <>
                      {facts.counts.logins_stay === 1 ? "1 login stays" : `${formatCount(facts.counts.logins_stay)} logins stay`}:
                      another shop or the staff console uses {facts.counts.logins_stay === 1 ? "it" : "them"}.
                    </>
                  )}
                </p>
              )}
            </div>

            <p className="mb-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
              {t(
                "Kept: the staff log line and a short record (name, number, owner phone and email, money totals).",
                "يبقى: سطر سجل الموظفين وسجل مختصر (الاسم، الرقم، رقم وإيميل صاحب المتجر، مجاميع الفلوس).",
              )}
            </p>

            {facts.money_moved && (
              <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                <p>
                  {t("Paid in", "دفع")} <b className="tabular-nums">{formatIQD(facts.money.paid_in_iqd)}</b> · {t("our fees", "رسومنا")}{" "}
                  <b className="tabular-nums">{formatIQD(facts.money.fees_iqd)}</b> · {t("wallet", "المحفظة")}{" "}
                  <b className="tabular-nums">{formatIQD(facts.money.wallet_iqd)}</b>
                  {moneyExtras(facts.money, lang)}.
                </p>
                <p className="mt-0.5">
                  {t("Past revenue and paying counts drop by this.", "الإيرادات السابقة وعدد المتاجر الدافعة ينزلون بهذا المقدار.")}
                </p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={forced}
                    onChange={(e) => setForced(e.target.checked)}
                    className="h-4 w-4 accent-amber-700"
                  />
                  {t("I know. Delete it anyway.", "أدري. احذفه بكل الأحوال.")}
                </label>
              </div>
            )}

            <p className="mb-1.5 text-[13px] font-semibold text-foreground">{t("Why?", "ليش؟")}</p>
            <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Saved in the staff log", "ينحفظ بسجل الموظفين")} className="mb-3" />

            <label htmlFor="delete-shop-number" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              {t("Type the shop number to confirm", "اكتب رقم المتجر حتى تأكد")}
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
                {t("Cancel", "إلغاء")}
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
                {remove.isPending ? t("Deleting...", "دا نحذف…") : t("Delete for good", "احذف نهائياً")}
              </button>
            </div>
          </PanelFields>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Arabic counts: the plural from 3 to 10, the single word otherwise ("11 طلب"). */
function arabicPlural(n: number): boolean {
  return n >= 3 && n <= 10;
}

function Count({ n, one, many, lang }: { n: number; one: string; many: string; lang: ConsoleLang }): ReactNode {
  const plural = lang === "ar" ? arabicPlural(n) : n !== 1;
  return (
    <span>
      <b className="tabular-nums">{formatCount(n)}</b> {plural ? many : one}
    </span>
  );
}

/** "حساب واحد يبقى: ..." for the logins another shop or the staff console still uses. */
function loginsStayAr(n: number): string {
  if (n === 1) return "حساب واحد يبقى: متجر ثاني أو لوحة الموظفين تستخدمه.";
  const count = n === 2 ? "حسابين" : `${formatCount(n)} ${arabicPlural(n) ? "حسابات" : "حساب"}`;
  return `${count} تبقى: متجر ثاني أو لوحة الموظفين تستخدمهم.`;
}

/** Receipts and card payments, when there were any. */
function moneyExtras(money: ShopDeletePreview["money"], lang: ConsoleLang = "en"): string {
  const parts: string[] = [];
  if (lang === "ar") {
    if (money.receipts_approved > 0) {
      const n = money.receipts_approved;
      parts.push(n === 1 ? "وصل مقبول واحد" : `${formatCount(n)} ${arabicPlural(n) ? "وصولات مقبولة" : "وصل مقبول"}`);
    }
    if (money.card_payments > 0) {
      const n = money.card_payments;
      parts.push(n === 1 ? "دفعة وحدة بالبطاقة" : `${formatCount(n)} ${arabicPlural(n) ? "دفعات" : "دفعة"} بالبطاقة`);
    }
    return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
  }
  if (money.receipts_approved > 0) {
    parts.push(money.receipts_approved === 1 ? "1 approved receipt" : `${formatCount(money.receipts_approved)} approved receipts`);
  }
  if (money.card_payments > 0) {
    parts.push(money.card_payments === 1 ? "1 card payment" : `${formatCount(money.card_payments)} card payments`);
  }
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}

/** The toast after the delete: what went, and files the hourly job still has to remove. */
export function deletedWords(answer: DeleteAnswer, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    const shopAr = `${answer.shop_name ?? "المتجر"} #${answer.shop_number}`;
    if (answer.repeat) return `${shopAr} انحذف من قبل.`;
    if (answer.files === null) return `${shopAr} انحذف نهائياً. ملفاته تنشال خلال ساعة.`;
    return answer.files.left > 0
      ? `${shopAr} انحذف نهائياً. باقي ${formatCount(answer.files.left)} ملف، تنشال خلال ساعة.`
      : `${shopAr} انحذف نهائياً.`;
  }
  const shop = `${answer.shop_name ?? "The shop"} #${answer.shop_number}`;
  if (answer.repeat) return `${shop} was already deleted.`;
  // Files not removed now are removed by the hourly job.
  if (answer.files === null) return `Deleted ${shop} for good. Its files go within the hour.`;
  return answer.files.left > 0
    ? `Deleted ${shop} for good. ${formatCount(answer.files.left)} files go within the hour.`
    : `Deleted ${shop} for good.`;
}
