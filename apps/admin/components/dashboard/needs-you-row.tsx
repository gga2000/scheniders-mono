"use client";

import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { NeedCell, type Need } from "@/components/dashboard/need-cell";
import { useBellWork } from "@/components/layout/bell/use-bell-work";
import { lateCalls, needState, nothingWaits } from "@/components/dashboard/needs-you";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useNeedsMoney } from "@/hooks/use-needs-money";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { useSupportTasks } from "@/hooks/use-support-cases";
import { useSystemStatus } from "@/hooks/use-system-status";
import { formatWhen } from "@/lib/format";
import { partName } from "@/lib/system-status";
import { boardLead } from "@/lib/system-status-board";

/**
 * The Dashboard's first line: what waits on staff now, as four numbers, each
 * a link to where that work is done. The numbers are the reads those pages
 * use themselves, so a number and its page cannot disagree. A super admin
 * sees the whole team's late calls, support staff their own.
 */
export function NeedsYouRow() {
  const { role } = useAdminAuth();
  const nowMs = useLiveTick(60_000);
  const receipts = useReceiptsQueue();
  // The ones added by themselves wait for a second look, on the same page.
  const secondLooks = useBellWork().data?.receipts.again ?? 0;
  const calls = useSupportTasks();
  const money = useNeedsMoney();
  const status = useSystemStatus();

  const now = new Date(nowMs);
  const wholeTeam = role === "super_admin";
  const late = calls.data ? lateCalls(calls.data.tasks, nowMs, wholeTeam ? null : calls.data.me) : [];
  const lead = status.data ? boardLead(status.data.board, nowMs) : null;
  // The checks themselves stopped: "0 parts down" would be a guess.
  const checksStopped = lead !== null && (lead.never || lead.stale);
  const oldestReceipt = receipts.data?.reduce<string | null>((first, r) => (first === null || r.created_at < first ? r.created_at : first), null) ?? null;

  const needs: Need[] = [
    {
      key: "receipts",
      label: "Receipts to check",
      href: "/payments",
      state: needState(receipts, (rows) => rows.length + secondLooks),
      note:
        oldestReceipt !== null
          ? `Oldest ${formatWhen(oldestReceipt, now)}`
          : secondLooks > 0
            ? `Added by ${secondLooks === 1 ? "itself" : "themselves"}, look again`
            : "None waiting",
      tone: "waiting",
      onRetry: () => void receipts.refetch(),
    },
    {
      key: "calls",
      label: "Late calls",
      href: "/support?view=today",
      // Whose calls to count is not known until the role is.
      state: role === null ? { kind: "loading" } : needState(calls, () => late.length),
      note: wholeTeam ? "The whole team's" : "Yours",
      tone: "wrong",
      onRetry: () => void calls.refetch(),
    },
    {
      key: "locked",
      label: "Shops locked",
      href: "/payments?tab=needs-money",
      state: needState(money, (list) => list.shops.filter((shop) => shop.reasons.includes("locked")).length),
      note: "Not paid",
      tone: "wrong",
      onRetry: () => void money.refetch(),
    },
    {
      key: "parts",
      label: "System parts down",
      href: "/status",
      state: checksStopped ? { kind: "unknown" } : needState(status, () => lead?.down.length ?? 0),
      note: checksStopped
        ? "The checks stopped"
        : lead === null || lead.down.length === 0
          ? "None down"
          : lead.down.map((part) => partName(part.part, "en")).join(", "),
      tone: "wrong",
      onRetry: () => void status.refetch(),
    },
  ];

  if (nothingWaits(needs.map((need) => need.state))) {
    return (
      <section aria-label="What needs you" className="flex min-h-[66px] flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 text-white">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <CircleCheck className="h-5 w-5 text-[#7fe0a6]" aria-hidden />
          Nothing waits on you
        </p>
        <div className="ml-auto flex flex-wrap gap-x-5 gap-y-1">
          {needs.map((need) => (
            <Link key={need.key} href={need.href} className="rounded text-[13px] text-white/65 underline-offset-2 hover:text-white hover:underline">
              {need.label} <span className="tabular-nums">0</span>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="What needs you" className="grid grid-cols-2 text-white lg:grid-cols-4 lg:divide-x lg:divide-white/10">
      {needs.map((need) => (
        <NeedCell key={need.key} need={need} />
      ))}
    </section>
  );
}
