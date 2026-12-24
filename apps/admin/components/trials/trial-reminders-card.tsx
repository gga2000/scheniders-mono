"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BellRing, Info, Lock } from "lucide-react";
import { Panel, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDay } from "@/lib/format";
import { failureOf, sendJson } from "@/lib/send-json";
import { ALREADY_GOES_OUT, TRIAL_REMINDER_INFO, type TrialReminderKey, type TrialReminderRow } from "@/lib/trial-reminders";
import { cn } from "@/lib/utils";
import { TRIAL_TOOLS_KEY } from "./exit-reason-picker";

function Switch({ on, disabled, label, onToggle }: { on: boolean; disabled: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed",
        on ? "bg-emerald-500" : "bg-foreground/15",
        disabled && "opacity-60",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] duration-200 motion-reduce:transition-none",
          on ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}

/**
 * The reminders that go out by themselves (idea 4): one switch each, all
 * off until Ali switches one on; sent and opened in the last 30 days beside
 * it. Above them, what the app already shows a trial shop, so nothing is
 * said twice. Only a super admin moves a switch.
 */
export function TrialRemindersCard({
  reminders,
  canSwitch,
  now,
}: {
  reminders: TrialReminderRow[];
  canSwitch: boolean;
  now: Date;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const queryClient = useQueryClient();
  const flip = useMutation({
    mutationFn: async ({ key, on }: { key: TrialReminderKey; on: boolean }) => {
      const answer = await sendJson("/api/trials/reminders", { key, on }, "PUT");
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Failed to switch the reminder", "ما كدرنا نغيّر التذكير"));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRIAL_TOOLS_KEY }),
  });
  const anyOn = reminders.some((r) => r.is_on);

  return (
    <Panel
      title={t("Reminders that go out by themselves", "تذكيرات تطلع وحدها")}
      aside={
        canSwitch ? (
          <ToneChip tone={anyOn ? "green" : "grey"} icon={BellRing}>
            {anyOn ? t("Some on", "بعضها شغال") : t("All off", "كلها مطفية")}
          </ToneChip>
        ) : (
          <ToneChip tone="grey" icon={Lock}>
            {t("Only Ali", "علي بس")}
          </ToneChip>
        )
      }
    >
      <ul className="divide-y divide-[var(--card-border)]">
        {reminders.map((row) => {
          const info = TRIAL_REMINDER_INFO[row.key];
          return (
            <li key={row.key} className="flex items-center gap-3 py-2.5">
              <span className="w-[52px] shrink-0 text-[13px] font-bold tabular-nums text-foreground">
                {t(`Day ${info.day}`, `يوم ${info.day}`)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-foreground">{info.title[lang]}</span>
                <span className="name-dir block truncate text-[13px] text-foreground/60" title={info.says}>
                  {info.when[lang]}
                </span>
              </span>
              <span className="name-dir shrink-0 text-[13px] tabular-nums text-foreground/60">
                {row.sent_30d > 0
                  ? t(`${row.sent_30d} sent · ${row.opened_30d} opened`, `${row.sent_30d} انرسل · ${row.opened_30d} انفتح`)
                  : row.changed_at && !row.is_on
                    ? t(`Off since ${formatDay(row.changed_at, now)}`, `مطفي من ${formatDay(row.changed_at, now, "ar")}`)
                    : t("Never sent", "ما انرسل")}
              </span>
              <Switch
                on={row.is_on}
                disabled={!canSwitch || flip.isPending}
                label={t(`${info.title.en}: ${row.is_on ? "on" : "off"}`, `${info.title.ar}: ${row.is_on ? "شغال" : "مطفي"}`)}
                onToggle={() => flip.mutate({ key: row.key, on: !row.is_on })}
              />
            </li>
          );
        })}
      </ul>
      {flip.isError && <p className="mt-2 text-[13px] text-[var(--ink-red)]">{flip.error.message}</p>}
      <div className="mt-3 rounded-2xl bg-foreground/[0.04] p-3">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground/80">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Already shown to every trial shop", "يطلع من قبل لكل متجر بالتجربة")}
        </p>
        <ul className="mt-1.5 space-y-0.5">
          {ALREADY_GOES_OUT.map((line) => (
            <li key={line.en} className="text-[13px] text-foreground/65">
              {line[lang]}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-foreground/60">
          {t(
            "Switched on, a reminder goes to the owner once, in the app and on the phone, between 10 AM and 9 PM, never two on one day.",
            "لما ينشغل، التذكير يروح لصاحب المتجر مرة وحدة، بالتطبيق وعلى الموبايل، بين 10 الصبح و9 بالليل، وما يطلع اثنين بنفس اليوم.",
          )}
        </p>
      </div>
    </Panel>
  );
}
