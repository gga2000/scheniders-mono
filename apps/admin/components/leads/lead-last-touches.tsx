import { UserPlus } from "lucide-react";
import { Panel } from "@/components/shared/kit";
import { ACTIVITY_TYPE_CONFIG, activityTitle, stageName } from "@/components/leads/lead-activity-timeline";
import { lastTouches } from "@/components/leads/lead-next-step";
import { formatDayTime, formatWhen } from "@/lib/format";
import type { Lead, LeadActivity } from "@/types/leads";

interface LeadLastTouchesProps {
  lead: Pick<Lead, "created_at" | "created_by_user">;
  activities: readonly LeadActivity[];
  /** Opens the tab that holds the whole history. */
  onSeeAll: () => void;
}

const personName = (person: LeadActivity["created_by_user"]) => person?.display_name ?? person?.email ?? null;

/** What happened with the lead last: three calls, notes, messages or stage changes, with who and when. */
export function LeadLastTouches({ lead, activities, onSeeAll }: LeadLastTouchesProps) {
  const touches = lastTouches(activities);
  return (
    <Panel
      title="Last three touches"
      aside={
        <button type="button" onClick={onSeeAll} className="text-[13px] font-semibold text-foreground/70 underline-offset-2 hover:text-foreground hover:underline">
          All activity
        </button>
      }
    >
      <ul className="grid grid-cols-1 gap-3">
        {touches.map((touch) => {
          const look = ACTIVITY_TYPE_CONFIG[touch.activity_type];
          const moved = touch.activity_type === "status_change" && touch.metadata?.from != null && touch.metadata?.to != null;
          return (
            <Touch
              key={touch.id}
              icon={look.icon}
              color={look.color}
              background={look.bg}
              what={moved ? `${stageName(touch.metadata.from)} to ${stageName(touch.metadata.to)}` : activityTitle(touch)}
              words={touch.description}
              who={personName(touch.created_by_user)}
              at={touch.created_at}
            />
          );
        })}
        {touches.length < 3 && (
          <Touch
            icon={UserPlus}
            color="var(--muted)"
            background="color-mix(in srgb, var(--foreground) 6%, transparent)"
            what="Added to the leads"
            words={null}
            who={personName(lead.created_by_user)}
            at={lead.created_at}
          />
        )}
      </ul>
      {touches.length === 0 && <p className="mt-3 text-[13px] text-foreground/70">Nobody has called, written or noted anything yet.</p>}
    </Panel>
  );
}

function Touch({
  icon: Icon,
  color,
  background,
  what,
  words,
  who,
  at,
}: {
  icon: typeof UserPlus;
  color: string;
  background: string;
  what: string;
  words: string | null;
  who: string | null;
  at: string;
}) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: background }} aria-hidden>
        <Icon className="h-4 w-4" style={{ color }} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[13px] font-semibold text-foreground" title={what}>
            {what}
          </p>
          <p className="shrink-0 text-[13px] text-foreground/70" title={formatDayTime(at)}>
            {who ? `${who} · ` : ""}
            {formatWhen(at)}
          </p>
        </div>
        {words && (
          <p className="name-dir truncate text-[13px] text-foreground/70" title={words}>
            {words}
          </p>
        )}
      </div>
    </li>
  );
}
