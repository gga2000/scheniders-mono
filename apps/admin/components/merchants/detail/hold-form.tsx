"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLiveTick } from "@/hooks/use-live-tick";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { reactivateWords, shopActionKey, type Comeback } from "@/lib/shop-actions";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { ConfirmButton, ErrorLine, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { postJson } from "@/lib/send-json";

interface HoldFormProps {
  shopId: string;
  shopName: string;
  /** "hold" stops the shop; "reactivate" brings a shop on hold back. */
  mode: "hold" | "reactivate";
  /** What the shop comes back as from hold (reactivateComeback). */
  comeback: Comeback;
  trialEndsAt: string | null;
  onDone: () => void;
}

/**
 * Put a shop on hold, or bring it back, after one sentence on what that means
 * for its fee. A hold waits for a reason, as every other step that stops or
 * changes a shop does; it goes on the staff log row and the shop's timeline.
 */
export function HoldForm({ shopId, shopName, mode, comeback, trialEndsAt, onDone }: HoldFormProps) {
  const t = useT();
  const lang = useConsoleLang();
  const [why, setWhy] = useState("");
  const now = new Date(useLiveTick(60_000));
  const ready = mode === "reactivate" || isStaffReason(why);
  const failed = useWriteFailed(
    shopId,
    mode === "hold"
      ? t(`${shopName} was not put on hold.`, `${shopName} ما انحط موقوف.`)
      : t(`${shopName} was not reactivated.`, `${shopName} ما رجع فعّال.`),
  );
  const change = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () =>
      postJson(
        `/api/merchants/${shopId}`,
        mode === "hold" ? { status: "suspended", reason: why.trim() } : { status: "active" },
        "PATCH",
      ),
    onSuccess: onDone,
    onError: failed,
  });

  return (
    <PanelFields busy={change.isPending}>
      <PanelTitle>{mode === "hold" ? t("Put on hold", "حطّه موقوف") : t("Reactivate", "رجّعه فعّال")}</PanelTitle>
      {mode === "hold" && (
        <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (the shop's timeline shows it)", "ليش؟ (يطلع بسجل المتجر)")} className="mb-3" />
      )}
      <WillHappen>
        {mode === "hold"
          ? t(
              "The shop goes on hold now. No monthly fee is charged while it is on hold.",
              "المتجر يصير موقوف هسه. ما ينسحب اشتراك شهري وهو موقوف.",
            )
          : reactivateWords(comeback, trialEndsAt, now, lang)}
      </WillHappen>
      <ErrorLine error={change.error} />
      {mode === "hold" && <ReasonFirst reason={why} />}
      <ConfirmButton
        tone={mode === "hold" ? "stop" : "go"}
        disabled={!ready || change.isPending}
        onClick={() => change.mutate()}
      >
        {change.isPending
          ? t("Saving...", "دا نحفظ…")
          : mode === "hold"
            ? t("Put on hold", "حطّه موقوف")
            : t("Reactivate", "رجّعه فعّال")}
      </ConfirmButton>
    </PanelFields>
  );
}
