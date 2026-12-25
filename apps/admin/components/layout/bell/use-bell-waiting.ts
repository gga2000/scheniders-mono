"use client";

import { useBillingCheck } from "@/components/shared/billing-check-alert";
import { useHourlyJobs } from "@/components/shared/hourly-jobs-alert";
import { usePrimeLinkRequests } from "@/components/shared/prime-link-requests-section";
import { useTopupRequests } from "@/components/shared/topup-requests-section";
import { useWhatsAppHealth } from "@/components/shared/whatsapp-health-alert";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useSupportWaitingCount } from "@/hooks/use-support-cases";
import { hasPermission } from "@/lib/admin-permissions";
import { useConsoleLang } from "@/lib/console-lang";
import type { AdminAction } from "@/types/admin";
import { BELL_SOURCES, bellFailure, bellRows, type BellFailure, type BellRow, type BellSource } from "./bell-rows";
import { useBellWork } from "./use-bell-work";

export interface BellRetry extends BellFailure {
  /** An earlier answer is still shown, so its number may be old. */
  kept: boolean;
  retrying: boolean;
  retry: () => void;
}

export interface BellWaiting {
  rows: BellRow[];
  failures: BellRetry[];
  /** Some check has not answered yet: "nothing waits" cannot be said. */
  pending: boolean;
  /** What waits on this person: the red number. */
  count: number;
  /** Reads again what the bell opens on, when it is older than a minute. */
  freshen: () => void;
}

/** Everything the bell's first tab shows, from the reads the frame already makes. */
export function useBellWaiting(): BellWaiting {
  const { role, accessCheckFailed } = useAdminAuth();
  const lang = useConsoleLang();
  const work = useBellWork();
  const reads = {
    receipts: useTopupRequests(),
    chats: useSupportWaitingCount(),
    work,
    prime: usePrimeLinkRequests(),
    whatsapp: useWhatsAppHealth(),
    hourly: useHourlyJobs(),
    billing: useBillingCheck(),
  } satisfies Record<BellSource, unknown>;

  // A role that could not be read hides no alarm: the page's own notice says the check failed.
  const can = (action: AdminAction) => role === null || hasPermission(role, action);
  const roleComing = role === null && !accessCheckFailed;

  // A read that never answered goes back to pending for every try, with no error (round 25 UX new 1).
  const failed = (source: BellSource) => {
    const read = reads[source];
    return read.isError || (read.data === undefined && read.errorUpdateCount > 0);
  };

  const rows = roleComing
    ? []
    : bellRows(
        {
          receipts: reads.receipts.data,
          chats: reads.chats.data,
          work: reads.work.data,
          prime: reads.prime.data,
          whatsapp: reads.whatsapp.data,
          hourly: reads.hourly.data,
          billing: reads.billing.data,
        },
        { can, lang, now: new Date() },
      );
  const failures = roleComing
    ? []
    : BELL_SOURCES.filter(failed).map((source) => ({
        ...bellFailure(source, can, lang),
        kept: reads[source].data !== undefined,
        retrying: reads[source].isFetching,
        retry: () => void reads[source].refetch(),
      }));

  return {
    rows,
    failures,
    pending: roleComing || BELL_SOURCES.some((source) => reads[source].data === undefined && !failed(source)),
    count: rows.reduce((sum, row) => sum + (row.mine ? row.count : 0), 0),
    freshen: () => {
      if (work.isStale && !work.isFetching && work.data !== undefined) void work.refetch();
    },
  };
}
