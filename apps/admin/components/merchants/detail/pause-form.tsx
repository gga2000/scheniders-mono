"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { daysAr, formatDayTime } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { endAfterDays, shopActionKey } from "@/lib/shop-actions";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { Choice, ConfirmButton, ErrorLine, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { postJson } from "@/lib/send-json";

const DAYS = [1, 3, 7, 30];

const BLOCKS = [
  { key: "new_orders", label: "New orders", labelAr: "طلبات جديدة" },
  { key: "new_products", label: "New products", labelAr: "منتجات جديدة" },
  { key: "team_invites", label: "Team invites", labelAr: "دعوات الفريق" },
  { key: "storefront_writes", label: "Storefront edits", labelAr: "تعديلات واجهة المتجر" },
] as const;

type BlockKey = (typeof BLOCKS)[number]["key"];

/** New orders stop by default; the rest only when staff tick them. */
const FIRST_BLOCKS: Record<BlockKey, boolean> = {
  new_orders: true,
  new_products: false,
  team_invites: false,
  storefront_writes: false,
};

/**
 * Pause a shop for some days: the chosen parts stop, the rest keep working,
 * and the pause lifts on its own on the day the line above the button gives.
 */
export function PauseForm({ shopId, shopName, onDone }: { shopId: string; shopName: string; onDone: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const [days, setDays] = useState(7);
  const [why, setWhy] = useState("");
  const [blocks, setBlocks] = useState(FIRST_BLOCKS);
  const stopped = BLOCKS.filter((b) => blocks[b.key]).map((b) => b.label.toLowerCase());
  const stoppedAr = BLOCKS.filter((b) => blocks[b.key]).map((b) => b.labelAr);
  const ready = isStaffReason(why) && stopped.length > 0;

  const failed = useWriteFailed(shopId, t(`${shopName} was not paused.`, `${shopName} ما توقف مؤقتاً.`));
  const pause = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () => postJson(`/api/merchants/${shopId}/pause`, { duration_days: days, reason: why.trim(), blocks }),
    onSuccess: onDone,
    onError: failed,
  });

  return (
    <PanelFields busy={pause.isPending}>
      <PanelTitle>{t("Pause the shop", "وقّف المتجر مؤقتاً")}</PanelTitle>
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        {DAYS.map((d) => (
          <Choice key={d} selected={days === d} onClick={() => setDays(d)}>
            {t(d === 1 ? "1 day" : `${d} days`, daysAr(d))}
          </Choice>
        ))}
      </div>
      <p className="mb-1.5 text-[13px] text-foreground/70">{t("What stops", "شنو يتوقف")}</p>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {BLOCKS.map((b) => (
          <label key={b.key} className="flex cursor-pointer items-center gap-2 text-[13px] text-foreground">
            <input
              type="checkbox"
              checked={blocks[b.key]}
              onChange={(e) => setBlocks((prev) => ({ ...prev, [b.key]: e.target.checked }))}
              className="h-3.5 w-3.5 accent-foreground"
            />
            {t(b.label, b.labelAr)}
          </label>
        ))}
      </div>
      <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (the shop page shows it)", "ليش؟ (يطلع بصفحة المتجر)")} className="mb-3" />
      {/* Said once the days and parts are chosen; only the button waits for the reason (round 20). */}
      {stopped.length > 0 && (
        <WillHappen>
          {lang === "ar" ? (
            `${stoppedAr.join("، ")} تتوقف لحد ${formatDayTime(endAfterDays(null, days), undefined, "ar")}، بعدين الإيقاف ينشال وحده.`
          ) : (
            <>
              {stopped.join(", ").replace(/^./, (c) => c.toUpperCase())} stop until{" "}
              {formatDayTime(endAfterDays(null, days))}, then the pause lifts on its own.
            </>
          )}
        </WillHappen>
      )}
      <ErrorLine error={pause.error} />
      {stopped.length > 0 && <ReasonFirst reason={why} />}
      <ConfirmButton tone="stop" disabled={!ready || pause.isPending} onClick={() => pause.mutate()}>
        {pause.isPending
          ? t("Pausing...", "دا نوقّف…")
          : t(`Pause for ${days === 1 ? "1 day" : `${days} days`}`, `وقّف لمدة ${daysAr(days)}`)}
      </ConfirmButton>
    </PanelFields>
  );
}
