"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, MessageSquareText, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useSupportNeedsUs, useSupportStartConversation } from "@/hooks/use-support-cases";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { SHOPS_AR, countAr } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  SHOP_PROBLEM_LABELS,
  SHOP_PROBLEM_LABELS_AR,
  formatAgo,
  leadProblem,
  problemDetail,
  problemOpener,
  type NeedsUsShop,
} from "@/lib/support";

const CARD = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";

interface SupportNeedsUsProps {
  /** Show a conversation in the inbox. */
  onOpenCase: (caseId: string) => void;
}

/**
 * Shops with something wrong right now, so the team writes before the
 * merchant has to. Each one opens with a first line staff can edit.
 */
export function SupportNeedsUs({ onOpenCase }: SupportNeedsUsProps) {
  const t = useT();
  const shops = useSupportNeedsUs();
  const now = useLiveTick(60_000);

  if (shops.isLoading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(CARD, "h-28 animate-pulse")} />
        ))}
      </div>
    );
  }

  // A failed 60 s re-read keeps the rows, so a first message being typed (and
  // its send's id) stays; the line says the list is old (round 24, UX new 1).
  if (shops.isError && !shops.data) {
    return (
      <LoadError
        what={t("the shops that need us", "المتاجر اللي تحتاجنا")}
        shows="list"
        onRetry={() => void shops.refetch()}
        retrying={shops.isFetching}
        error={shops.error}
      />
    );
  }

  const list = shops.data ?? [];
  const stale = <StaleLine read={shops} what={t("the shops that need us", "المتاجر اللي تحتاجنا")} kept="list" />;
  if (list.length === 0) {
    return (
      <div className="space-y-3">
        {stale}
        <div className={cn(CARD, "flex flex-col items-center gap-2 px-6 py-16 text-center text-foreground/70")}>
          <CheckCircle2 className="h-8 w-8" />
          <p className="text-sm font-medium">{t("Every shop looks fine right now.", "كل المتاجر تمام هسه.")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {stale}
      <p className="text-sm text-foreground-muted">
        {t(
          `${list.length} shop${list.length === 1 ? "" : "s"} with something wrong. Write first, before they have to ask.`,
          list.length === 1 ? "متجر واحد بيه مشكلة. اكتبله أول، قبل لا يحتاج يسأل." : `${countAr(list.length, SHOPS_AR)} بيها مشكلة. اكتبلهم أول، قبل لا يحتاجون يسألون.`,
        )}
      </p>
      <ul className="space-y-3">
        {list.map((shop) => (
          <ShopRow key={shop.tenant_id} shop={shop} now={now} onOpenCase={onOpenCase} />
        ))}
      </ul>
    </div>
  );
}

function ShopRow({ shop, now, onOpenCase }: { shop: NeedsUsShop; now: number; onOpenCase: (caseId: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const start = useSupportStartConversation();
  const [draft, setDraft] = useState<string | null>(null);
  // A first message not yet sent survives an ended sign-in's reload: leaving asks first.
  useLeaveGuard(draft !== null && draft.trim() !== "");
  const openCase = shop.open_case;

  const send = () => {
    if (draft === null || draft.trim() === "" || start.isPending) return;
    start.mutate(
      { tenantId: shop.tenant_id, body: draft },
      {
        onSuccess: ({ caseId }) => {
          setDraft(null);
          toast.success(t(`Sent to ${shop.owner_name ?? shop.business_name}`, `انرسلت لـ ${shop.owner_name ?? shop.business_name}`));
          onOpenCase(caseId);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <li className={cn(CARD, "px-4 py-3.5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
            <span className="name-dir">{shop.business_name}</span>
            {shop.display_id !== null && <span className="text-xs font-medium text-foreground/70">#{shop.display_id}</span>}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-foreground/70">
            <span className="flex items-center gap-1">
              <UserRound className="h-3 w-3" />
              <span className="name-dir">{shop.owner_name ?? t("No active member", "ماكو عضو فعّال")}</span>
            </span>
            <span className="name-dir">
              {shop.last_contact_at
                ? t(`We last wrote ${formatAgo(shop.last_contact_at, now)}`, `آخر مرة كتبنا ${formatAgo(shop.last_contact_at, now, "ar")}`)
                : t("We never wrote to them", "ما كتبنالهم أبد")}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {openCase && (
            <button
              type="button"
              onClick={() => onOpenCase(openCase.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              {openCase.status === "waiting_us" ? t("Waiting on us", "ينتظرنا") : t("Open conversation", "افتح المحادثة")}
            </button>
          )}
          {!openCase && shop.owner_name === null && (
            <span className="name-dir py-1.5 text-xs text-foreground/70">{t("No active member to write to", "ماكو عضو فعّال نكتبله")}</span>
          )}
          {!openCase && draft === null && shop.owner_name !== null && (
            <button
              type="button"
              onClick={() => setDraft(problemOpener(leadProblem(shop.problems)))}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-fg)]"
            >
              <Send className="h-3.5 w-3.5" />
              {t("Write first", "اكتب أول")}
            </button>
          )}
        </div>
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {shop.problems.map((p) => {
          const detail = problemDetail(p.code, p.detail, lang);
          return (
            <li
              key={p.code}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-[var(--ink-amber)]"
            >
              <AlertTriangle className="h-3 w-3" />
              <span className="name-dir">{(lang === "ar" ? SHOP_PROBLEM_LABELS_AR : SHOP_PROBLEM_LABELS)[p.code]}</span>
              {detail && (
                <span className="name-dir max-w-[320px] truncate font-medium" title={detail}>
                  {detail}
                </span>
              )}
              {p.since && p.code !== "trial_ending" && (
                <span className="name-dir font-normal">{formatAgo(p.since, now, lang)}</span>
              )}
            </li>
          );
        })}
      </ul>

      {draft !== null && (
        <div className="mt-3 space-y-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={4000}
            aria-label={t(`First message to ${shop.business_name}`, `أول رسالة لـ ${shop.business_name}`)}
            className="name-dir w-full resize-none rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-foreground/70">
              {t(
                `Goes to ${shop.owner_name}'s Help chat with a phone ping. Edit it first if you like.`,
                `تروح لمحادثة المساعدة مال ${shop.owner_name} ويا تنبيه بالموبايل. عدّلها أول إذا تحب.`,
              )}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-foreground/70 transition-colors hover:bg-foreground/5"
              >
                {t("Cancel", "إلغاء")}
              </button>
              <button
                type="button"
                onClick={send}
                disabled={draft.trim() === "" || start.isPending}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-fg)] transition-colors disabled:cursor-not-allowed disabled:bg-[#e4e1db] disabled:text-[#5f5b55] dark:disabled:bg-[#3a3a3a] dark:disabled:text-[#b5b5b5]"
              >
                {start.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {t("Send", "دز")}
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
