"use client";

import { Panel, ToneChip } from "@/components/shared/kit";
import { buildGates, type GateCounts } from "@/lib/build-gates";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The approved ideas that wait for a number (build plan package 7), with how
 * far each number is. A number that is reached turns green: time to build.
 */
export function GatesPanel({ counts, nowMs }: { counts: GateCounts | null; nowMs: number }) {
  const lang = useConsoleLang();
  const t = useT();
  const word = ([en, ar]: readonly [string, string]) => (lang === "ar" ? ar : en);

  return (
    <Panel title={t("Ideas waiting for a number", "أفكار تنتظر رقمها")}>
      {counts === null ? (
        <p className="text-sm text-[var(--ink-red)]">{t("Could not load the counts.", "ما كدرنا نقرا العد.")}</p>
      ) : (
        <ul className="space-y-4">
          {buildGates(counts, nowMs).map((gate) => {
            const ready = gate.value >= gate.target;
            const share = Math.min(1, gate.value / gate.target);
            return (
              <li key={gate.key}>
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 text-sm font-semibold text-foreground">{word(gate.what)}</p>
                  {ready ? (
                    <ToneChip tone="green">{t("Reached, build it", "وصل، نبنيها")}</ToneChip>
                  ) : (
                    <p className="shrink-0 text-sm tabular-nums text-foreground/70">
                      <span className="font-semibold text-foreground">{formatCount(gate.value)}</span> / {formatCount(gate.target)}
                    </p>
                  )}
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-foreground/[0.06]" aria-hidden="true">
                  <div className={cn("h-2 rounded-full", ready ? "bg-emerald-500" : "bg-foreground/80")} style={{ width: `${share * 100}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-foreground/70">{gate.ideas.map(word).join(lang === "ar" ? "، " : ", ")}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
