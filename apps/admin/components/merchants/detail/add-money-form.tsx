"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatCount, formatIQD } from "@/lib/format";
import { requestKey, shopKey, type RequestIds } from "@/lib/request-ids";
import { shopActionKey, typedAmount } from "@/lib/shop-actions";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { staffTopUpOutOfRange } from "@/lib/quick-top-up";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { Choice, ConfirmButton, ErrorLine, FieldInput, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { postJson, wasAlreadyDone } from "@/lib/send-json";

const PRESETS = [5_000, 10_000, 50_000, 100_000];

interface AddMoneyFormProps {
  shopId: string;
  shopName: string;
  balance: number;
  /** Held by the page, so a reopened form sends the same top-up with the same id. */
  requestIds: RequestIds;
  onDone: () => void;
  /** What the wallet lacks for the next charge: offered first, with its reason (the shop window). */
  suggest?: { amount: number; label: string } | null;
  /** The button also names the shop: in the shop window staff page from shop to shop. */
  namesShop?: boolean;
}

/**
 * Money staff add to a shop's wallet by hand: cash at the office, a transfer
 * with no receipt. How it came is required, so the timeline can say it. The
 * button names the amount, and the line above it the wallet after.
 */
export function AddMoneyForm({ shopId, shopName, balance, requestIds, onDone, suggest = null, namesShop = false }: AddMoneyFormProps) {
  const t = useT();
  const lang = useConsoleLang();
  // A suggested amount staff may not add (under the floor) is not offered.
  const offered = suggest && staffTopUpOutOfRange(suggest.amount) === null ? suggest : null;
  const [preset, setPreset] = useState<number | null>(offered?.amount ?? null);
  const [typed, setTyped] = useState("");
  const [how, setHow] = useState("");

  const amount = preset ?? typedAmount(typed);
  const outOfRange = amount === null ? null : staffTopUpOutOfRange(amount, lang);
  const amountOk = amount !== null && outOfRange === null;
  const ready = amountOk && isStaffReason(how);

  const failed = useWriteFailed(shopId, t(`No money was added to ${shopName}.`, `ما انضافت فلوس لـ ${shopName}.`));

  const add = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: (value: number) =>
      postJson("/api/billing/topup", {
        tenant_id: shopId,
        amount: value,
        description: how.trim(),
        // The same amount sent again before a success (a double press, a retry,
        // a reopened panel with the words typed anew) credits once.
        request_id: requestIds.idFor(requestKey(shopKey(shopId), value)),
      }),
    onSuccess: (answer, value) => {
      requestIds.done();
      if (wasAlreadyDone(answer)) {
        toast.success(
          t(
            `${formatIQD(value)} was already added to ${shopName}, so it was not added again.`,
            `${formatIQD(value)} انضافت قبل لـ ${shopName}، فما انضافت مرة ثانية.`,
          ),
        );
      }
      onDone();
    },
    onError: failed,
  });

  return (
    <PanelFields busy={add.isPending}>
      <PanelTitle aside={t(`Wallet now ${formatIQD(balance)}`, `المحفظة هسه ${formatIQD(balance)}`)}>{t("Add money", "ضيف فلوس")}</PanelTitle>
      {offered && (
        <Choice
          selected={preset === offered.amount}
          onClick={() => {
            setPreset(offered.amount);
            setTyped("");
          }}
          className="mb-1.5 flex w-full items-center justify-between gap-2"
        >
          <span>{formatCount(offered.amount)}</span>
          <span className="font-medium">{offered.label}</span>
        </Choice>
      )}
      <div className="mb-2 grid grid-cols-4 gap-1.5">
        {PRESETS.map((value) => (
          <Choice
            key={value}
            selected={preset === value}
            onClick={() => {
              setPreset(value);
              setTyped("");
            }}
            className="px-1 text-center"
          >
            {formatCount(value)}
          </Choice>
        ))}
      </div>
      <FieldInput
        inputMode="numeric"
        aria-label={t("Other amount in IQD", "مبلغ ثاني بالـ IQD")}
        placeholder={t("Other amount, IQD", "مبلغ ثاني، IQD")}
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setPreset(null);
        }}
        className="mb-2 tabular-nums"
      />
      <StaffReasonInput
        value={how}
        onChange={setHow}
        placeholder={t("How did it come? Cash, transfer...", "شلون وصلت؟ كاش، تحويل...")}
        className="mb-3"
      />
      {outOfRange !== null && <p className="mb-2 text-[13px] text-[var(--ink-red)]">{outOfRange}</p>}
      {/* Said once the amount is chosen; only the button waits for how it came (round 20). */}
      {amountOk && <WillHappen>{t(`Wallet after: ${formatIQD(balance + amount)}.`, `المحفظة بعدها: ${formatIQD(balance + amount)}.`)}</WillHappen>}
      <ErrorLine error={add.error} />
      {amountOk && <ReasonFirst reason={how}>{t("Write how it came first.", "اكتب شلون وصلت أول.")}</ReasonFirst>}
      <ConfirmButton disabled={!ready || add.isPending} onClick={() => amount !== null && add.mutate(amount)}>
        {add.isPending ? (
          t("Adding...", "دا نضيف…")
        ) : amountOk ? (
          namesShop ? (
            <>
              {t(`Add ${formatIQD(amount)} to`, `ضيف ${formatIQD(amount)} لـ`)} <bdi>{shopName}</bdi>
            </>
          ) : (
            t(`Add ${formatIQD(amount)}`, `ضيف ${formatIQD(amount)}`)
          )
        ) : (
          t("Add money", "ضيف فلوس")
        )}
      </ConfirmButton>
    </PanelFields>
  );
}
