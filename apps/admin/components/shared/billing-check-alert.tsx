"use client";

import Link from "next/link";
import { CalendarX, Scale } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { useT } from "@/lib/console-lang";
import { MONEY_PROBLEM_WORDS, MONEY_PROBLEM_WORDS_AR, moneyFaults, moneyFaultsByKind, moneyIssueSchema } from "@/lib/money-check";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";

const missedSchema = z.object({ tenant_id: z.string(), business_name: z.string().nullable(), due: z.string() });
const checkSchema = z.object({
  trialsNotBilled: z.array(missedSchema),
  renewalsMissed: z.array(missedSchema),
  moneyIssues: z.array(moneyIssueSchema),
});
export type BillingCheck = z.infer<typeof checkSchema>;

/** Shops the daily renewal job missed, and what the money check found; checked every 10 minutes. */
export function useBillingCheck() {
  return useQuery({
    queryKey: ["admin", "billing-check"],
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async () => {
      const res = await adminFetch("/api/billing-check");
      if (!res.ok) throw new Error(`Billing check failed: ${res.status}`);
      return checkSchema.parse(await res.json());
    },
    refetchInterval: 10 * 60_000,
  });
}

export function billingCheckCount(check: BillingCheck | undefined): number {
  return check ? check.trialsNotBilled.length + check.renewalsMissed.length + moneyFaults(check.moneyIssues).length : 0;
}

const SHOWN = 3;

type ShopRow = { tenant_id: string; business_name: string | null };

/** Up to three shops, each opening its page, then how many more. */
function Shops({ rows, onOpen }: { rows: readonly ShopRow[]; onOpen?: () => void }) {
  const more = rows.length - SHOWN;
  return (
    <>
      {rows.slice(0, SHOWN).map((row, i) => (
        <span key={row.tenant_id}>
          {i > 0 && ", "}
          <Link href={`/merchants/${row.tenant_id}`} onClick={onOpen} className="font-medium underline underline-offset-2">
            {row.business_name ?? row.tenant_id.slice(0, 8)}
          </Link>
        </span>
      ))}
      {more > 0 && ` +${more}`}
    </>
  );
}

/** Each shop once, in the order the check found them. */
function uniqueShops(rows: readonly ShopRow[]): ShopRow[] {
  return rows.filter((row, i) => rows.findIndex((other) => other.tenant_id === row.tenant_id) === i);
}

/**
 * The bell's red row when the daily renewal job missed a shop, or the money
 * check found a fee, month, wallet, message or payment that does not match
 * the rules. The renewal words name the job, not the shop: the shop page's
 * "Not renewed" means renewal is off, a month left unrenewed on purpose
 * (round 21, UX new 6).
 */
export function BillingCheckAlert({ check, onOpen }: { check: BillingCheck; onOpen?: () => void }) {
  const t = useT();
  const renewalMissed = check.trialsNotBilled.length + check.renewalsMissed.length > 0;
  const money = moneyFaultsByKind(check.moneyIssues);
  return (
    <div className="flex items-start gap-3 border-b border-[var(--card-border)] bg-red-500/5 px-4 py-3 dark:bg-red-950/30" data-testid="billing-check-alert">
      <span className="mt-0.5 text-[var(--ink-red)]">
        {renewalMissed ? <CalendarX className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
      </span>
      <div className="min-w-0 space-y-1">
        {renewalMissed && <p className="text-xs font-semibold text-[var(--ink-red)]">{t("The daily renewal job missed shops", "شغلة التجديد اليومية فوّتت متاجر")}</p>}
        {check.trialsNotBilled.length > 0 && (
          <p className="text-xs text-[var(--ink-red)]">
            {t("Trials it did not reach:", "تجارب ما وصلتلها:")} <Shops rows={check.trialsNotBilled} onOpen={onOpen} />
          </p>
        )}
        {check.renewalsMissed.length > 0 && (
          <p className="text-xs text-[var(--ink-red)]">
            {t("Months it did not reach:", "أشهر ما وصلتلها:")} <Shops rows={check.renewalsMissed} onOpen={onOpen} />
          </p>
        )}
        {money.length > 0 && <p className="text-xs [&:not(:first-child)]:pt-2 font-semibold text-[var(--ink-red)]">{t("The money check found a mismatch", "فحص الفلوس لكى شي ما يطابق")}</p>}
        {money.map((group) => (
          <p key={group.kind} className="text-xs text-[var(--ink-red)]">
            {t(MONEY_PROBLEM_WORDS[group.kind], MONEY_PROBLEM_WORDS_AR[group.kind])} ({group.issues.length}): <Shops rows={uniqueShops(group.issues)} onOpen={onOpen} />
          </p>
        ))}
      </div>
    </div>
  );
}
