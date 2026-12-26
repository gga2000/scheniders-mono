"use client";

import { TriangleAlert, X } from "lucide-react";
import { LogCallForm } from "@/components/merchants/shop-window/log-call-form";
import { useNow } from "@/components/merchants/shop-window/shop-window-facts";
import { CopyableText } from "@/components/shared/copyable-text";
import { useWindowFacts } from "@/hooks/use-window-facts";
import { useQueryClient } from "@tanstack/react-query";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { HEALTH_KEY, type ShopAtRisk } from "@/lib/shops-at-risk";
import { CALL_OUTCOME_LABELS, CALL_OUTCOME_LABELS_AR } from "@/lib/support";

/**
 * Under a row while staff are on the phone: the number, what the message
 * says as something to open with, and the shop window's own call form, so a
 * call logged here lands on the shop's timeline and in the caller's calls due.
 */
export function RiskCallPanel({ shop, message, onClose }: { shop: ShopAtRisk; message: string; onClose: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const now = useNow();
  const queryClient = useQueryClient();
  const facts = useWindowFacts(shop.tenant_id).data ?? null;
  const call = shop.called_today;
  // The reader's own call of the last minutes: the form says it, and offers to change it.
  const mine = facts?.my_recent_call ?? null;

  const saved = () => {
    void queryClient.invalidateQueries({ queryKey: HEALTH_KEY });
    void queryClient.invalidateQueries({ queryKey: ["admin", "merchant", shop.tenant_id] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
    onClose();
  };

  return (
    <section
      aria-label={t(`Call with ${shop.business_name}`, `اتصال ويا ${shop.business_name}`)}
      className="relative mt-3.5 flex gap-8 border-t border-[var(--card-border)] pb-1 pt-4"
    >
      <div className="min-w-0 flex-1 space-y-4">
        <div>
          <p className="text-[13px] text-foreground/70">{t("Owner's number", "رقم صاحب المتجر")}</p>
          <CopyableText value={shop.owner_phone ?? ""} className="mt-0.5 text-[22px] font-bold tabular-nums text-foreground" iconClassName="opacity-100" />
        </div>
        {call && !mine && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2 text-[13px] font-medium text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="name-dir min-w-0">
              {t(
                `${call.by} already called ${formatWhen(call.at, now)}: ${CALL_OUTCOME_LABELS[call.outcome].toLowerCase()}.`,
                `اكو اتصال من ${call.by} ${formatWhen(call.at, now, lang)}: ${CALL_OUTCOME_LABELS_AR[call.outcome]}.`,
              )}
            </span>
          </p>
        )}
        <div>
          <p className="text-[13px] text-foreground/70">{t("What the WhatsApp message says", "شنو تكول رسالة الواتساب")}</p>
          <p lang="ar" className="name-dir mt-1 max-w-[56ch] whitespace-pre-wrap text-sm leading-6 text-foreground/85">{message}</p>
        </div>
      </div>
      <div className="w-[360px] shrink-0 pr-9">
        <LogCallForm
          shopId={shop.tenant_id}
          shopName={shop.business_name}
          recent={mine}
          promised={facts?.call_back?.due_at ?? null}
          renewalTopic={facts?.renewal_call?.topic ?? null}
          now={now}
          onDone={saved}
        />
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("Close without logging", "سد بلا تسجيل")}
        title={t("Close without logging", "سد بلا تسجيل")}
        className="absolute right-0 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
