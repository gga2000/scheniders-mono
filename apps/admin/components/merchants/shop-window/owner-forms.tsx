"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, MailCheck, Store } from "lucide-react";
import { normalizeIraqiMobile } from "@scheniders/shared";
import { useT } from "@/lib/console-lang";
import { sendJson, failureOf, postJson } from "@/lib/send-json";
import { shopActionKey } from "@/lib/shop-actions";
import { OwnerContactAnswerSchema, SharedShopSchema, type SharedShop } from "@/lib/shop-window-steps";
import { useShopWindow } from "@/store/use-shop-window";
import { ConfirmButton, ErrorLine, FieldInput, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "@/components/merchants/detail/action-ui";

const REASON_MIN = 3;
const REASON_MAX = 300;

/** Who the login link goes to: the owner's own login email, read by the server again on send. */
export function LoginLinkForm({ shopId, ownerEmail, onDone }: { shopId: string; ownerEmail: string | null; onDone: () => void }) {
  const t = useT();
  const failed = useWriteFailed(shopId, t("No login link was sent.", "ما انبعث رابط دخول."));
  const send = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () => postJson(`/api/merchants/${shopId}/window/login-link`, {}),
    onSuccess: () => {
      toast.success(t(`Login link sent to ${ownerEmail ?? "the owner"}.`, `انبعث رابط الدخول لـ ${ownerEmail ?? "صاحب المتجر"}.`));
      onDone();
    },
    onError: failed,
  });
  return (
    <PanelFields busy={send.isPending}>
      <PanelTitle>{t("Send a login link", "دز رابط دخول")}</PanelTitle>
      {ownerEmail ? (
        <>
          <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-foreground/[0.04] px-3 py-2.5">
            <MailCheck className="h-4 w-4 shrink-0 text-foreground/70" aria-hidden />
            <bdi className="min-w-0 truncate text-[13px] font-semibold text-foreground" title={ownerEmail}>
              {ownerEmail}
            </bdi>
          </div>
          <WillHappen>
            {t(
              "A one-time link goes to the owner's login email. Opening it signs them in to Orders. It works once and makes no new account.",
              "يروح رابط لمرة وحدة لإيميل دخول صاحب المتجر. من يفتحه يدخل على الطلبات. يشتغل مرة وحدة وما يسوي حساب جديد.",
            )}
          </WillHappen>
          <ErrorLine error={send.error} />
          <ConfirmButton disabled={send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? t("Sending...", "دا ندز…") : t(`Send the link to ${ownerEmail}`, `دز الرابط لـ ${ownerEmail}`)}
          </ConfirmButton>
        </>
      ) : (
        <p className="text-[13px] text-foreground/75">{t("This shop has no owner login to send a link to.", "هذا المتجر ما عنده حساب دخول لصاحبه حتى ندزله رابط.")}</p>
      )}
    </PanelFields>
  );
}

type Checked = { to: string; from: string | null; shared: SharedShop[] };

/**
 * Change the owner's phone or login email (package 3, idea 26), Ali only.
 * Two presses: Check, which tests the new value and lists the other shops
 * that already use the phone, then the confirm button that repeats the new
 * value. A reason is asked for and kept on the log with the old and new
 * value.
 */
export function OwnerContactForm({
  shopId,
  field,
  current,
  onDone,
}: {
  shopId: string;
  field: "phone" | "email";
  current: string | null;
  onDone: () => void;
}) {
  const t = useT();
  const open = useShopWindow((s) => s.open);
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [sameOwner, setSameOwner] = useState(false);

  const value = field === "phone" ? normalizeIraqiMobile(typed) : typed.trim().toLowerCase();
  const valueOk = field === "phone" ? value !== null : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value ?? "");
  const reasonOk = reason.trim().length >= REASON_MIN;
  const failed = useWriteFailed(shopId, field === "phone" ? t("The phone was not changed.", "ما تغيّر الرقم.") : t("The login email was not changed.", "ما تغيّر الإيميل."));

  const body = (dryRun: boolean) => ({ field, value, reason: reason.trim(), dry_run: dryRun, shared_ok: sameOwner });

  const check = useMutation({
    mutationFn: async () => {
      const answer = await sendJson(`/api/merchants/${shopId}/window/owner-contact`, body(true));
      if (!answer.ok) throw failureOf(answer.status, answer.data);
      const parsed = OwnerContactAnswerSchema.parse(answer.data);
      return { to: parsed.to ?? value ?? "", from: parsed.from ?? null, shared: parsed.shared_with ?? [] } satisfies Checked;
    },
    onSuccess: (answer) => {
      setChecked(answer);
      setSameOwner(false);
    },
  });

  const save = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: async () => {
      const answer = await sendJson(`/api/merchants/${shopId}/window/owner-contact`, body(false));
      if (answer.status === 409 && typeof answer.data === "object" && answer.data !== null && "shared_with" in answer.data) {
        // Another shop took the number between the check and the save: show it and ask again.
        const shared = SharedShopSchema.array().safeParse(answer.data.shared_with);
        if (shared.success && value) setChecked({ to: value, from: checked?.from ?? null, shared: shared.data });
        setSameOwner(false);
      }
      if (!answer.ok) throw failureOf(answer.status, answer.data);
      return answer.data;
    },
    onSuccess: () => {
      toast.success(
        field === "phone" ? t(`Phone changed to ${value}.`, `الرقم صار ${value}.`) : t(`Login email changed to ${value}.`, `إيميل الدخول صار ${value}.`),
      );
      onDone();
    },
    onError: failed,
  });

  const fresh = checked !== null && checked.to === value;
  const shared = fresh ? checked.shared : [];
  const ready = fresh && reasonOk && (shared.length === 0 || sameOwner);

  return (
    <PanelFields busy={check.isPending || save.isPending}>
      <PanelTitle>{field === "phone" ? t("Change the owner's phone", "غيّر رقم صاحب المتجر") : t("Change the login email", "غيّر إيميل الدخول")}</PanelTitle>
      <p className="mb-2 text-[13px] text-foreground/70">
        {t("Now:", "هسه:")}{" "}
        <bdi className="font-semibold tabular-nums text-foreground">{current ?? t("none", "ماكو")}</bdi>
      </p>
      <FieldInput
        autoFocus
        inputMode={field === "phone" ? "tel" : "email"}
        type={field === "phone" ? "tel" : "email"}
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setChecked(null);
        }}
        placeholder={field === "phone" ? "07XX XXX XXXX" : "owner@example.com"}
        aria-label={field === "phone" ? t("New phone", "الرقم الجديد") : t("New login email", "إيميل الدخول الجديد")}
        className="mb-2 tabular-nums"
      />
      {typed.trim() !== "" && !valueOk && (
        <p className="mb-2 text-[13px] text-[var(--ink-red)]">
          {field === "phone" ? t("An Iraqi mobile: 07 and 9 more digits.", "رقم موبايل عراقي: 07 و9 أرقام بعدها.") : t("A whole email address.", "إيميل كامل.")}
        </p>
      )}
      <FieldInput
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={REASON_MAX}
        placeholder={t("Why? e.g. the owner changed number", "ليش؟ مثلاً صاحب المتجر غيّر رقمه")}
        aria-label={t("Reason", "السبب")}
        className="mb-3"
      />

      {field === "email" && (
        <p className="mb-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t(
            "The owner signs in with the new email from now on. Every device is signed out, and the old email, its Google login and saved passkeys stop working. The password stays the same.",
            "من هسه صاحب المتجر يدخل بالإيميل الجديد. كل الأجهزة تطلع من الحساب، والإيميل القديم ودخول كوكل مالته ومفاتيح المرور المحفوظة توكف. الباسوورد يبقى نفسه.",
          )}
        </p>
      )}

      {fresh && shared.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-400/30 dark:bg-amber-400/10">
          <p className="mb-2 text-[13px] font-semibold text-amber-900 dark:text-amber-200">
            {t(`This number is on ${shared.length} other ${shared.length === 1 ? "shop" : "shops"}:`, `هذا الرقم على ${shared.length === 1 ? "متجر ثاني" : shared.length === 2 ? "متجرين ثانيين" : `${shared.length} متاجر ثانية`}:`)}
          </p>
          <ul className="mb-2 space-y-1">
            {shared.map((shop) => (
              <li key={shop.id}>
                <button
                  type="button"
                  onClick={() => open(shop.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] text-foreground hover:bg-amber-100/70 dark:hover:bg-amber-400/15"
                >
                  <Store className="h-3.5 w-3.5 shrink-0 text-foreground/60" aria-hidden />
                  <bdi className="min-w-0 flex-1 name-dir truncate" title={shop.name}>
                    {shop.name}
                  </bdi>
                  <span className="shrink-0 tabular-nums text-foreground/70">#{shop.code}</span>
                </button>
              </li>
            ))}
          </ul>
          <label className="flex items-start gap-2 text-[13px] text-foreground">
            <input type="checkbox" checked={sameOwner} onChange={(e) => setSameOwner(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-700" />
            {t("I checked: it is the same owner.", "تأكدت: نفس صاحب المتجر.")}
          </label>
        </div>
      )}

      {fresh && (
        <p className="mb-3 flex flex-wrap items-center gap-1.5 text-[13px] text-foreground/75">
          <bdi className="tabular-nums line-through decoration-foreground/40">{checked.from ?? current ?? t("none", "ماكو")}</bdi>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          <bdi className="font-semibold tabular-nums text-foreground">{checked.to}</bdi>
        </p>
      )}

      <ErrorLine error={save.error ?? check.error} />
      {valueOk && <ReasonFirst reason={reason} />}
      {fresh ? (
        <ConfirmButton disabled={!ready || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t("Saving...", "دا نحفظ…") : field === "phone" ? t(`Change the phone to ${checked.to}`, `غيّر الرقم لـ ${checked.to}`) : t(`Move the login to ${checked.to}`, `انقل الدخول لـ ${checked.to}`)}
        </ConfirmButton>
      ) : (
        <ConfirmButton disabled={!valueOk || !reasonOk || check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? t("Checking...", "دا نتأكد…") : t("Check it first", "تأكد منه أول")}
        </ConfirmButton>
      )}
      <p className="mt-2 text-[13px] text-foreground/70">{t("Logged with your name, the old and the new value.", "ينسجل باسمك، ويا القديم والجديد.")}</p>
    </PanelFields>
  );
}
