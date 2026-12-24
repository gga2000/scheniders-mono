"use client";

import { Activity, Inbox } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { formatWhen } from "@/lib/format";
import { TONE } from "@/components/shared/kit";
import { stepTone } from "@/lib/activity-kinds";
import { cn } from "@/lib/utils";
import { staffActionText, staffLogSummary } from "@/lib/staff-actions";

/** Home shows the newest few; "View all" opens the log. */
const ROWS = 8;

interface ActivityFeedProps {
  activities: Array<{
    id: string;
    action: string;
    details: Record<string, unknown> | null;
    tenant_id: string | null;
    created_at: string;
    admin_user_id: string | null;
    admin_label: string | null;
    actor_email: string | null;
  }>;
  /** The shops' names by id: the log row holds only the id. */
  shopNames?: ReadonlyMap<string, string>;
  isLoading?: boolean;
}

function SkeletonRow() {
  return (
    <div className="flex gap-3 py-3 border-b border-[var(--card-border)] last:border-0">
      <div className="mt-1.5 flex-shrink-0">
        <div className="w-2 h-2 rounded-full bg-gray-200/50 animate-pulse" />
      </div>
      <div className="flex-1 space-y-2">
        <div className="h-4 w-32 rounded bg-gray-200/40 animate-pulse" />
        <div className="h-3 w-48 rounded bg-gray-200/30 animate-pulse" />
      </div>
      <div className="h-3 w-12 rounded bg-gray-200/30 animate-pulse flex-shrink-0 mt-1" />
    </div>
  );
}

export function ActivityFeed({ activities, shopNames, isLoading }: ActivityFeedProps) {
  const items = useMemo(() => {
    return activities.slice(0, ROWS).map((activity) => ({
      ...activity,
      tone: stepTone(activity.action, activity.details),
      actor: activity.admin_label ?? activity.actor_email,
      shop: activity.tenant_id ? shopNames?.get(activity.tenant_id) ?? null : null,
      text: staffActionText(activity.action, activity.details),
      relativeTime: formatWhen(activity.created_at),
      summary: staffLogSummary(activity.action, activity.details),
    }));
  }, [activities, shopNames]);

  return (
    <div className="pastel-card p-5 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--pastel-mint)]/40 flex items-center justify-center">
            <Activity className="w-4 h-4 text-[var(--ink-teal)]" />
          </div>
          <h3 className="font-bold text-foreground text-sm">Recent activity</h3>
        </div>
        <Link
          href="/activity"
          className="text-xs font-semibold text-foreground/70 hover:text-foreground/80 transition-colors"
        >
          View all
        </Link>
      </div>

      {/* Activity List */}
      {isLoading ? (
        <div>
          {[1, 2, 3, 4, 5].map((i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-foreground/70">
          <Inbox className="h-10 w-10 mb-3" />
          <p className="text-sm font-medium">No activity yet</p>
          <p className="text-xs mt-1">What staff do in the console shows here.</p>
        </div>
      ) : (
        <div>
          {items.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 py-3 border-b border-[var(--card-border)] last:border-0"
            >
              {/* Dot */}
              <div className="mt-1.5 flex-shrink-0">
                <div className={cn("h-2 w-2 rounded-full", TONE[item.tone].solid)} />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground">
                  <span className="font-semibold">{item.text}</span>
                </p>
                {(item.actor || item.shop || item.summary) && (
                  <div className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-xs text-foreground/70">
                    {item.actor && <span className="name-dir max-w-[30%] shrink-0 truncate font-semibold" title={item.actor}>{item.actor}</span>}
                    {item.shop && item.tenant_id && (
                      <>
                        {item.actor && <span aria-hidden>{"\u00b7"}</span>}
                        <Link href={`/merchants/${item.tenant_id}`} title={item.shop} className="name-dir max-w-[40%] shrink-0 truncate underline-offset-2 hover:text-foreground hover:underline">
                          {item.shop}
                        </Link>
                      </>
                    )}
                    {item.summary && (
                      <>
                        {(item.actor || item.shop) && <span aria-hidden>{"\u00b7"}</span>}
                        <p className="name-dir min-w-0 truncate" title={item.summary}>{item.summary}</p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Time */}
              <span className="text-xs text-foreground/70 flex-shrink-0 mt-0.5 whitespace-nowrap">
                {item.relativeTime}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
