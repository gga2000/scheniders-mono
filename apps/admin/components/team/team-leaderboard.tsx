"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Trophy, ChevronUp, ChevronDown, Users } from "lucide-react";
import type { AdminEmployee } from "@/types/leads";
import { EmptyState, TABLE_HEAD } from "@/components/shared/kit";
import { formatCount, formatIQD } from "@/lib/format";
import { PersonLink, personName } from "./person-face";

interface TeamLeaderboardProps {
  employees: AdminEmployee[];
}

type SortKey = "leads_added" | "leads_converted" | "stores_built" | "commission_earned" | "total_actions";

const count = (one: string, many: string) => (n: number) => `${formatCount(n)} ${n === 1 ? one : many}`;

/** The columns, and how the podium says a person's number in each. */
const COLUMNS: { key: SortKey; head: string; by: string; say: (n: number) => string }[] = [
  { key: "leads_added", head: "Leads added", by: "leads added", say: count("lead added", "leads added") },
  { key: "leads_converted", head: "Converted", by: "leads converted", say: count("lead converted", "leads converted") },
  { key: "stores_built", head: "Stores built", by: "stores built", say: count("store built", "stores built") },
  { key: "commission_earned", head: "Commission, IQD", by: "commission", say: formatIQD },
  { key: "total_actions", head: "Actions", by: "actions", say: count("action", "actions") },
];

/** Left to right on screen: second, first, third. The step's colour is a soft tint with its own ink, readable in both themes. */
const PODIUM = [
  { place: 1, label: "2nd", height: "h-28", step: "bg-slate-500/15 text-[var(--ink-slate)]", ring: "ring-gray-300" },
  { place: 0, label: "1st", height: "h-36", step: "bg-amber-500/15 text-[var(--ink-amber)]", ring: "ring-yellow-400" },
  { place: 2, label: "3rd", height: "h-24", step: "bg-orange-500/15 text-[var(--ink-orange)]", ring: "ring-orange-400" },
] as const;

export function TeamLeaderboard({ employees }: TeamLeaderboardProps) {
  const [sortKey, setSortKey] = useState<SortKey>("leads_converted");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // The podium and the rank always count from the best; only the rows turn round.
  const ranked = useMemo(() => [...employees].sort((a, b) => b[sortKey] - a[sortKey]), [employees, sortKey]);
  const rows = useMemo(() => {
    const placed = ranked.map((emp, i) => ({ emp, rank: i + 1 }));
    return sortDir === "desc" ? placed : placed.reverse();
  }, [ranked, sortDir]);

  const column = COLUMNS.find((c) => c.key === sortKey) ?? COLUMNS[0];
  // A podium only means something when the top three have a number to rank by.
  const hasTop3 = ranked.length >= 3 && ranked.slice(0, 3).every((emp) => emp[sortKey] > 0);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  return (
    <div className="space-y-5">
      {hasTop3 && (
        <section aria-label="Top three" className="pastel-card px-6 pt-5">
          <div className="mb-5 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[var(--ink-amber)]" aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-foreground">Top three</h2>
            <p className="text-[13px] text-foreground/70">by {column.by}</p>
          </div>

          <div className="flex items-end justify-center gap-4 md:gap-8">
            {PODIUM.map(({ place, label, height, step, ring }) => {
              const emp = ranked[place];
              const name = personName(emp);
              return (
                <Link key={emp.id} href={`/team/${emp.id}`} className="group flex w-28 flex-col items-center md:w-36">
                  <div
                    className={cn(
                      "mb-2 flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-[var(--primary-fg)] ring-4 md:h-16 md:w-16",
                      ring,
                    )}
                    style={{
                      background: emp.avatar_url ? `url(${emp.avatar_url}) center/cover` : "var(--primary)",
                    }}
                  >
                    {!emp.avatar_url && name.charAt(0).toUpperCase()}
                  </div>
                  <p className="name-dir max-w-full truncate text-sm font-bold text-foreground underline-offset-2 group-hover:underline" title={name}>
                    {name}
                  </p>
                  <p className="mt-0.5 text-center text-[13px] font-semibold tabular-nums text-foreground">{column.say(emp[sortKey])}</p>
                  {sortKey !== "commission_earned" && (
                    <p className="mt-0.5 text-center text-xs tabular-nums text-foreground/70">{formatIQD(emp.commission_earned)}</p>
                  )}
                  <div className={cn("mt-3 flex w-24 items-start justify-center rounded-t-xl pt-2 text-sm font-bold", height, step)}>{label}</div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section aria-label="Everyone" className="pastel-card overflow-hidden">
        <h2 className="px-5 pb-3 pt-5 text-[15px] font-semibold text-foreground">Everyone</h2>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="No team members yet">
            People you add with Add employee show here with their leads, stores and commission.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--card-border)]">
                  <th className={cn(TABLE_HEAD, "w-14 pl-5")}>Rank</th>
                  <th className={TABLE_HEAD}>Person</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} aria-sort={c.key !== sortKey ? "none" : sortDir === "desc" ? "descending" : "ascending"} className={cn(TABLE_HEAD, "text-right last:pr-5")}>
                      <button
                        type="button"
                        onClick={() => handleSort(c.key)}
                        className={cn("inline-flex items-center gap-0.5 transition-colors hover:text-foreground", c.key === sortKey && "text-foreground")}
                      >
                        {c.head}
                        {c.key === sortKey &&
                          (sortDir === "desc" ? <ChevronDown className="h-3 w-3" aria-hidden="true" /> : <ChevronUp className="h-3 w-3" aria-hidden="true" />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ emp, rank }) => (
                  <tr key={emp.id} className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors">
                    <td className="py-3 pl-5 pr-4 font-bold tabular-nums text-foreground/80">{rank}</td>
                    <td className="max-w-[300px] px-4 py-3">
                      <PersonLink person={emp} note={emp.email} />
                    </td>
                    {COLUMNS.map((c) => (
                      <td
                        key={c.key}
                        className={cn("px-4 py-3 text-right tabular-nums last:pr-5", c.key === sortKey ? "font-semibold text-foreground" : "text-foreground/80")}
                      >
                        {formatCount(emp[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
