"use client";

import { useState } from "react";
import { Loader2, Repeat } from "lucide-react";
import { Panel, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { repeatWords, type StaffRepeat } from "@/lib/staff-repeats";
import { cn } from "@/lib/utils";

/** The tasks that repeat, for a super admin on My work: who, how often, when it was last done, and Stop. */
export function RepeatsPanel({
  repeats,
  now,
  onStop,
  stoppingId,
}: {
  repeats: StaffRepeat[];
  now: Date;
  onStop?: (id: string) => void;
  stoppingId: string | null;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <Panel title={t("Tasks that repeat", "شغلات تتكرر")} aside={<span className="text-[13px] tabular-nums text-foreground/60">{repeats.length}</span>}>
      {repeats.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-foreground/65">
          {t("Give someone a task and pick every day, week or month. It lands on their list by itself.", "انطي شغلة واختار كل يوم أو أسبوع أو شهر، وتنزل بقائمته وحدها.")}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {repeats.map((r) => {
            const words = repeatWords(r, lang);
            const sure = asking === r.id;
            return (
              <li key={r.id} className="flex items-start gap-3">
                <Repeat className="mt-1 h-4 w-4 shrink-0 text-foreground/50" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-foreground" title={r.title}>{r.title}</p>
                  <p className="truncate text-[13px] text-foreground/65" title={`${r.to_name} · ${words}`}>{r.to_name} · {words}</p>
                  {!r.to_active ? (
                    <ToneChip tone="amber">{t("Waiting: no access now", "واكفة: ما عنده دخول")}</ToneChip>
                  ) : (
                    r.last_done_at && <p className="text-[13px] text-foreground/65">{t(`Last done ${formatWhen(r.last_done_at, now, lang)}`, `آخر مرة خلصت ${formatWhen(r.last_done_at, now, lang)}`)}</p>
                  )}
                  {sure && <p className="mt-1 text-[13px] text-foreground/80">{t("No new ones will land. One already on the list stays.", "بعد ما تنزل من جديد. والموجودة بالقائمة تبقى.")}</p>}
                </div>
                {onStop && (
                  <button
                    type="button"
                    disabled={stoppingId !== null}
                    onClick={() => (sure ? onStop(r.id) : setAsking(r.id))}
                    onBlur={() => setAsking(null)}
                    className={cn(
                      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors disabled:opacity-50",
                      sure ? "border-red-600 bg-red-600 text-white hover:bg-red-700" : "border-[var(--card-border)] text-foreground/80 hover:bg-foreground/5",
                    )}
                  >
                    {stoppingId === r.id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    {sure ? t("Yes, stop", "إي، وكفها") : t("Stop", "وكفها")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
