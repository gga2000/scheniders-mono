"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileText, SearchX, X } from "lucide-react";
import { DayFilter } from "@/components/activity/day-filter";
import { FilterSelect } from "@/components/activity/filter-select";
import { StepChangeValues } from "@/components/activity/step-change";
import { LoadError } from "@/components/shared/load-error";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD, TONE, ToneChip } from "@/components/shared/kit";
import { ShopPicker, type PickedShop } from "@/components/shared/shop-picker";
import { StaleLine } from "@/components/shared/stale-line";
import { Pager } from "@/components/team/pager";
import { useAllAdminUsers } from "@/hooks/use-admin-users";
import { useLiveTick } from "@/hooks/use-live-tick";
import { stepChange } from "@/lib/activity-change";
import { activityAddress, activityRequest, hasActivityFilter, rangeWords, readActivityFilters, type ActivityFilters } from "@/lib/activity-filters";
import { ACTIVITY_KINDS, isActivityKind, stepTone } from "@/lib/activity-kinds";
import { adminFetch } from "@/lib/admin-fetch";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDayTime, formatWhen } from "@/lib/format";
import { okOrLoadFailure } from "@/lib/load-failure";
import { staffActionText, staffLogSummary } from "@/lib/staff-actions";
import { cn } from "@/lib/utils";

interface ActivityStep {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  tenant_id: string | null;
  /** Who took the step, named as the Merchants badge and the shop's timeline name it (logActor). */
  actor: string;
  created_at: string;
  business_name: string | null;
}

interface ActivityResponse {
  logs: ActivityStep[];
  total: number;
  page: number;
  limit: number;
  /** The shop filtered by; null when there is no such shop any more. */
  shop?: { id: string; business_name: string | null; display_id: number | null } | null;
}

const PAGE_SIZE = 50;

/**
 * The staff log, by person, shop, kind and day (board idea 14). The filters
 * live in the address, so a filtered view is a link; the database does the
 * filtering, so the count and the pages are of the filtered log.
 */
export function ActivityLog() {
  const router = useRouter();
  const address = useSearchParams();
  const filters = useMemo(() => readActivityFilters(address), [address]);
  const filtered = hasActivityFilter(filters);
  const tick = useLiveTick(60_000);
  const today = dayOf(tick);
  const staff = useAllAdminUsers();
  const [picked, setPicked] = useState<PickedShop | null>(null);
  // "Pick days" is open before any day is picked; a clear closes it too.
  const [clears, setClears] = useState(0);

  const request = activityRequest(filters, PAGE_SIZE);
  const pageRead = useQuery<ActivityResponse>({
    queryKey: ["admin", "activity", request],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(request), "the activity log");
      return res.json();
    },
    staleTime: 30_000,
    // Kept only for the shop's name: rows of other filters are never shown as these.
    placeholderData: keepPreviousData,
  });
  const { error, refetch, isFetching } = pageRead;
  const data = pageRead.isPlaceholderData ? undefined : pageRead.data;
  const isLoading = pageRead.isLoading || pageRead.isPlaceholderData;

  const total = data?.total ?? 0;
  const topRef = useRef<HTMLDivElement>(null);
  const go = (next: ActivityFilters) => router.replace(activityAddress(next), { scroll: false });
  const setFilter = (change: Partial<ActivityFilters>) => go({ ...filters, page: 1, ...change });
  const clear = () => {
    setClears((n) => n + 1);
    go({ person: null, shop: null, kind: null, from: null, to: null, page: 1 });
  };
  const turnPage = (page: number) => {
    go({ ...filters, page });
    topRef.current?.scrollIntoView({ block: "start" });
  };

  const shop = filters.shop === null ? null : shopPicked(filters.shop, picked, pageRead.data?.shop, isLoading);
  const person = filters.person === null ? null : (staff.data?.find((s) => s.id === filters.person)?.display_name ?? "One person");
  const kind = ACTIVITY_KINDS.find((k) => k.value === filters.kind)?.label ?? null;
  const filterWords = [person, shop?.name ?? null, kind, rangeWords(filters, new Date(tick))].filter((word) => word !== null);
  const noneMatch = filtered && data?.logs.length === 0;
  const count = `${formatCount(total)} step${total === 1 ? "" : "s"}`;

  return (
    <div ref={topRef} className="p-4 md:p-6 space-y-4">
      <PageHead title="Activity log" note={data ? `${count}${filtered ? (total === 1 ? " matches" : " match") : ""}${total > 0 ? ", newest first" : ""}` : "What staff did in the console"}>
        {/* Up here so that turning a filter on never adds a line and pushes the list down. */}
        {filtered && !noneMatch && <ClearFilters onClick={clear} />}
      </PageHead>

      <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Person" value={filters.person ?? ""} onChange={(id) => setFilter({ person: id || null })} className="w-[160px]">
          <option value="">Everyone</option>
          {filters.person && !staff.data?.some((s) => s.id === filters.person) && <option value={filters.person}>One person</option>}
          {staff.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.active === false ? `${s.display_name} (removed)` : s.display_name}
            </option>
          ))}
        </FilterSelect>
        <ShopPicker
          look="filter"
          clearLabel="Show every shop"
          picked={shop}
          onPick={(next) => {
            setPicked(next);
            setFilter({ shop: next.id });
          }}
          onClear={() => setFilter({ shop: null })}
        />
        <FilterSelect label="Kind of step" value={filters.kind ?? ""} onChange={(value) => setFilter({ kind: isActivityKind(value) ? value : null })} className="w-[180px]">
          <option value="">All steps</option>
          {ACTIVITY_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </FilterSelect>
        <DayFilter key={clears} range={filters} today={today} onChange={setFilter} />
      </div>
      {staff.isLoadingError && (
        <LoadFailedLine what="the staff list" error={staff.error} onRetry={() => void staff.refetch()} retrying={staff.isFetching} />
      )}
      <StaleLine read={pageRead} what="the activity log" kept="list" />

      {isLoading ? (
        <SkeletonRows count={10} row="h-11" />
      ) : !data ? (
        <LoadError what="the activity log" shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : noneMatch ? (
        <section className="pastel-card flex flex-col items-center pb-10">
          <EmptyState icon={SearchX} title="No steps match these filters" />
          <div className="-mt-6 flex max-w-xl flex-wrap justify-center gap-1.5 px-6">
            {filterWords.map((word) => (
              <ToneChip key={word} tone="grey" className="max-w-full">
                <span className="name-dir truncate" title={word}>{word}</span>
              </ToneChip>
            ))}
          </div>
          <div className="mt-4">
            <ClearFilters onClick={clear} />
          </div>
        </section>
      ) : data.logs.length === 0 ? (
        <section className="pastel-card">
          <EmptyState icon={FileText} title="No steps yet">
            What staff do in the console shows here.
          </EmptyState>
        </section>
      ) : (
        <div className="pastel-card overflow-x-auto">
          <table className="w-full table-fixed text-sm max-lg:min-w-[900px]">
            <thead>
              <tr className="border-b border-[var(--card-border)]">
                <th className={cn(TABLE_HEAD, "w-[130px] pl-5")}>Time</th>
                <th className={cn(TABLE_HEAD, "w-[27%]")}>Step</th>
                <th className={TABLE_HEAD}>Details</th>
                <th className={cn(TABLE_HEAD, "w-[18%]")}>Shop</th>
                <th className={cn(TABLE_HEAD, "w-[11%] pr-5")}>Who</th>
              </tr>
            </thead>
            <tbody>
              {data.logs.map((step) => (
                <StepRow key={step.id} step={step} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && <Pager page={data.page} pages={Math.ceil(total / PAGE_SIZE)} onPage={turnPage} />}
    </div>
  );
}

/** The shop in the filter by name: from the pick just made, else from the log's answer (a link carries only its id). */
function shopPicked(id: string, picked: PickedShop | null, read: ActivityResponse["shop"], loading: boolean): PickedShop {
  if (read?.id === id) return { id, name: read.business_name ?? "Shop with no name", number: read.display_id };
  if (picked?.id === id) return picked;
  return { id, name: loading ? "Loading the shop" : read === null ? "Deleted shop" : "One shop", number: null };
}

function ClearFilters({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-my-1 inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground"
    >
      <X className="h-4 w-4" aria-hidden="true" />
      Clear filters
    </button>
  );
}

function StepRow({ step }: { step: ActivityStep }) {
  const tone = stepTone(step.action, step.details);
  const change = stepChange(step.action, step.details);
  const summary = staffLogSummary(step.action, step.details, change.said);
  return (
    <tr className="border-b border-[var(--card-border)] align-baseline last:border-0 hover:bg-foreground/[0.02] transition-colors">
      <td className="whitespace-nowrap py-3 pl-5 pr-4 text-foreground/70" title={formatDayTime(step.created_at)}>
        {formatWhen(step.created_at)}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-baseline gap-2.5">
          <span className={cn("h-2 w-2 shrink-0 -translate-y-px rounded-full", TONE[tone].solid)} aria-hidden="true" />
          <span className="name-dir min-w-0 font-semibold text-foreground">{staffActionText(step.action, step.details)}</span>
        </div>
      </td>
      <td className="space-y-1 px-4 py-3 text-foreground/80">
        {change.values.length > 0 && <StepChangeValues values={change.values} stops={tone === "red"} />}
        {summary && (
          <span className={cn("name-dir line-clamp-2", change.values.length > 0 && "text-[13px] text-foreground/70")} title={summary}>
            {summary}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <StepShop step={step} />
      </td>
      <td className="name-dir truncate py-3 pl-4 pr-5 text-foreground/80" title={step.actor}>
        {step.actor}
      </td>
    </tr>
  );
}

/** The shop a step was about, as a link to its page. A deleted shop has none. */
function StepShop({ step }: { step: ActivityStep }) {
  if (!step.tenant_id) return null;
  if (!step.business_name) return <span className="text-foreground/70">Deleted shop</span>;
  return (
    <Link href={`/merchants/${step.tenant_id}`} title={step.business_name} className="name-dir block truncate text-foreground underline-offset-2 hover:underline">
      {step.business_name}
    </Link>
  );
}
