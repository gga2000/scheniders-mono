"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { FilterSelect } from "@/components/activity/filter-select";
import { MAIN_BUTTON, Panel, QUIET_BUTTON } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { PARTS, partName, partSchema, type Part } from "@/lib/system-status";
import { cn } from "@/lib/utils";

/** Super admins' switch for a part nobody needs an alert about. */
export interface SwitchTools {
  onSwitch: (part: Part, off: boolean, note: string) => void;
  switching: boolean;
}

/**
 * Parts we do not watch: beige on the page, never an alert, and the way to
 * stop watching one or watch it again. The part itself is not touched, and
 * the card says so: it once read "Switch off", as if a press stopped the
 * orders. WhatsApp is not watched since 14 Dec, on purpose.
 */
export function WatchPanel({
  off,
  nowMs,
  tools,
}: {
  off: Array<{ part: Part; off_since: string; note: string }>;
  nowMs: number;
  tools?: SwitchTools;
}) {
  const lang = useConsoleLang();
  const t = useT();
  const offParts = new Set(off.map((o) => o.part));
  const watched = PARTS.filter((p) => !offParts.has(p));
  const [picked, setPicked] = useState<Part | null>(null);
  const [note, setNote] = useState("");

  return (
    <Panel title={t("Parts we do not watch", "أجزاء ما نراقبها")}>
      {off.length === 0 ? (
        <p className="text-sm text-foreground/70">{t("None: every part is watched.", "ماكو: كل الأجزاء تحت المراقبة.")}</p>
      ) : (
        <ul className="space-y-3">
          {off.map((o) => (
            <li key={o.part} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{partName(o.part, lang)}</p>
                <p className="text-xs text-foreground/70">
                  {t("Since", "من")} {formatDayTime(o.off_since, new Date(nowMs), lang)}
                </p>
                {o.note && <p className="text-xs text-foreground/70">{o.note}</p>}
              </div>
              {tools && (
                <button type="button" className={cn(QUIET_BUTTON, "shrink-0 whitespace-nowrap")} disabled={tools.switching} onClick={() => tools.onSwitch(o.part, false, "")}>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  {t("Watch again", "ارجع راقبه")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {tools && watched.length > 0 && (
        <form
          className="mt-4 grid gap-2 border-t border-[var(--card-border)] pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (picked === null) return;
            tools.onSwitch(picked, true, note.trim());
            setPicked(null);
            setNote("");
          }}
        >
          <p className="text-sm font-semibold text-foreground">{t("Stop watching a part", "وكف مراقبة جزء")}</p>
          <p className="text-xs text-foreground/70">
            {t("The part itself keeps working. It only sends no alerts, until you watch it again.", "الجزء نفسه يبقى يشتغل. بس ما يدز تنبيه، لحد ما ترجع تراقبه.")}
          </p>
          <FilterSelect
            label={t("Pick a part", "اختار جزء")}
            value={picked ?? ""}
            onChange={(value) => {
              const part = partSchema.safeParse(value);
              setPicked(part.success ? part.data : null);
            }}
            className="mt-1 w-full"
          >
            <option value="">{t("Pick a part", "اختار جزء")}</option>
            {watched.map((part) => (
              <option key={part} value={part}>
                {partName(part, lang)}
              </option>
            ))}
          </FilterSelect>
          <input
            value={note}
            maxLength={200}
            onChange={(event) => setNote(event.target.value)}
            aria-label={t("Why, in a few words", "ليش، بكم كلمة")}
            placeholder={t("Why, in a few words", "ليش، بكم كلمة")}
            className="h-11 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-sm text-foreground placeholder:text-foreground/60"
          />
          <button type="submit" className={MAIN_BUTTON} disabled={picked === null || tools.switching} aria-busy={tools.switching}>
            {tools.switching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
            {picked === null ? t("Pick a part first", "اختار الجزء أول") : t("Stop watching it", "وكف مراقبته")}
          </button>
        </form>
      )}
    </Panel>
  );
}
