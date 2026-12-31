"use client";

import { DoorOpen, Undo2 } from "lucide-react";
import { EmptyState } from "@/components/shared/kit";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import { unfinishedCounts, type SignupMark, type UnfinishedSignup } from "@/lib/unfinished-signups";
import { UnfinishedSignupRow } from "./unfinished-signup-row";

/** The people who left the sign-up: three numbers, then one card each, who still waits for a message first. */
export function UnfinishedSignupsView({
  people,
  now,
  overrides,
  busy,
  failure,
  takenOff,
  onMark,
}: {
  people: readonly UnfinishedSignup[];
  now: Date;
  overrides?: StaffTextOverrides;
  busy: boolean;
  /** Why the last press was not saved. */
  failure: string | null;
  /** The person just taken off the list, who can be put back. */
  takenOff: UnfinishedSignup | null;
  onMark: (person: UnfinishedSignup, mark: SignupMark) => void;
}) {
  const t = useT();
  const counts = unfinishedCounts(people);
  return (
    <div className="space-y-4">
      <NumberStrip columns={3} label={t("Unfinished sign-ups, last 30 days", "اللي ما كمّلوا التسجيل، آخر 30 يوم")}>
        <NumberCell label={t("Waiting for a message", "ينتظرون رسالة")} value={formatCount(counts.waiting)} alert={counts.waiting > 0} />
        <NumberCell label={t("Messaged, not back yet", "راسلناهم وبعد ما رجعوا")} value={formatCount(counts.messaged)} />
        <NumberCell label={t("Came back, last 30 days", "رجعوا وفتحوا محلهم، آخر 30 يوم")} value={formatCount(counts.came_back)} />
      </NumberStrip>

      {failure && (
        <p role="alert" className="text-[13px] font-medium text-[var(--ink-red)]">
          {failure}
        </p>
      )}
      {takenOff && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-foreground/5 px-4 py-2.5 text-[13px] text-foreground/80">
          <span className="name-dir truncate" title={takenOff.shop_name}>
            {t(`${takenOff.shop_name || "This person"} is off the list.`, `انشال ${takenOff.shop_name || "هذا الشخص"} من القائمة.`)}
          </span>
          <button
            type="button"
            onClick={() => onMark(takenOff, "restored")}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-foreground hover:bg-foreground/5 disabled:opacity-50"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Put back", "رجّعه")}
          </button>
        </div>
      )}

      {people.length === 0 ? (
        <div className="pastel-card">
          <EmptyState icon={DoorOpen} title={t("Nobody left halfway", "ماكو أحد وكف بالنص")}>
            {t(
              "Someone who gives their WhatsApp number and leaves before the shop is made shows here 10 minutes later.",
              "اللي ينطي رقم واتسابه ويطلع قبل ما يفتح محله، يطلع هنا بعد 10 دقايق.",
            )}
          </EmptyState>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {people.map((person) => (
            <UnfinishedSignupRow
              key={person.id}
              person={person}
              now={now}
              overrides={overrides}
              busy={busy}
              onMark={(mark) => onMark(person, mark)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
