"use client";

import { useState } from "react";
import { AlertTriangle, Check, Loader2, Lock, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatDateKey, formatDayTime, formatIQD } from "@/lib/format";
import { CLOSE_NOTE_MAX, closeGap, closeState, gapWords, oursTotal, type CloseState, type DayClose, type MoneyClose, type SaveClose } from "@/lib/money-close";

const BOX =
  "h-10 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[15px] tabular-nums text-foreground outline-none focus:border-foreground/40";

/** "25,000" or "25000" as a whole number of dinars; null while it is not one. */
function figure(typed: string): number | null {
  const digits = typed.replace(/[,\s]/g, "");
  return /^\d{1,10}$/.test(digits) ? Number(digits) : null;
}

/** "+25,000 IQD", "-4,000 IQD", "0 IQD". */
const signed = (n: number) => (n > 0 ? `+${formatIQD(n)}` : formatIQD(n));

export function CloseDayView({
  data,
  onPickDay,
  onSave,
  saving,
}: {
  data: MoneyClose;
  onPickDay: (day: string) => void;
  onSave: (body: SaveClose) => void;
  saving: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const day = data.days.find((d) => d.day === data.day);
  const [editing, setEditing] = useState(false);
  if (!day) return null;
  const name = formatDateKey(day.day, false, lang);
  return (
    <section className="pastel-card p-4" aria-label={t("Close the day", "سكّر اليوم")} data-testid="close-day">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">{t(`Close the day, ${name}`, `سكّر اليوم، ${name}`)}</h3>
        <RecentDays data={data} onPickDay={onPickDay} />
      </div>
      {day.close && !editing ? (
        <Closed day={day} onEdit={() => setEditing(true)} />
      ) : (
        <CloseForm day={day} onSave={onSave} saving={saving} />
      )}
    </section>
  );
}

const CHIP: Record<CloseState, string> = {
  matches: "bg-emerald-500/12 text-[var(--ink-green)]",
  differs: "bg-amber-500/15 text-[var(--ink-amber)]",
  open: "border border-dashed border-foreground/30 text-foreground/75",
  quiet: "text-foreground/60",
};

/** The last seven days: closed and matching, closed with a difference, still open, or nothing came. */
function RecentDays({ data, onPickDay }: { data: MoneyClose; onPickDay: (day: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const words: Record<CloseState, string> = {
    matches: t("closed, it matches", "تسكّر ومطابق"),
    differs: t("closed with a difference", "تسكّر وبيه فرق"),
    open: t("not closed", "ما تسكّر"),
    quiet: t("no receipts", "ماكو وصولات"),
  };
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="close-recent">
      {data.days.slice(-7).map((d) => {
        const state = closeState(d);
        const label = formatDateKey(d.day, false, lang);
        return (
          <button
            key={d.day}
            type="button"
            aria-pressed={d.day === data.day}
            aria-label={`${label}: ${words[state]}`}
            title={`${label}: ${words[state]}`}
            onClick={() => onPickDay(d.day)}
            className={cn(
              "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold tabular-nums",
              CHIP[state],
              d.day === data.day && "ring-2 ring-foreground/60",
            )}
          >
            {state === "matches" && <Check className="h-3.5 w-3.5" aria-hidden />}
            {state === "differs" && <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
            {label}
          </button>
        );
      })}
    </div>
  );
}

function Closed({ day, onEdit }: { day: DayClose; onEdit: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!day.close) return null;
  const { close } = day;
  const gap = closeGap(day) ?? 0;
  return (
    <div className="mt-4 grid grid-cols-1 gap-3">
      <Figures ours={oursTotal(day)} apps={close.qi_iqd + close.zain_iqd} />
      <GapLine gap={gap} day={day} />
      {close.note && <p className="whitespace-pre-line rounded-xl bg-foreground/[0.04] px-3 py-2 text-[14px] text-foreground/85 [unicode-bidi:plaintext]">{close.note}</p>}
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-foreground/70">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {t(
            `Closed by ${close.closed_by}, ${formatDayTime(close.closed_at)}`,
            `سكّره ${close.closed_by}، ${formatDayTime(close.closed_at, undefined, lang)}`,
          )}
        </span>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-foreground hover:bg-foreground/5"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          {t("Correct it", "صححه")}
        </button>
      </div>
    </div>
  );
}

function CloseForm({ day, onSave, saving }: { day: DayClose; onSave: (body: SaveClose) => void; saving: boolean }) {
  const t = useT();
  const [qi, setQi] = useState(day.close ? formatCount(day.close.qi_iqd) : "");
  const [zain, setZain] = useState(day.close ? formatCount(day.close.zain_iqd) : "");
  const [note, setNote] = useState(day.close?.note ?? "");
  const qiIqd = figure(qi);
  const zainIqd = figure(zain);
  const ready = qiIqd !== null && zainIqd !== null;
  const rows = [
    { key: "qi", label: "Qi Card", ours: day.ours.qi_iqd, typed: qi, set: setQi, read: qiIqd },
    { key: "zain", label: "Zain Cash", ours: day.ours.zain_iqd, typed: zain, set: setZain, read: zainIqd },
  ];
  return (
    <form
      className="mt-3 grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !saving) onSave({ day: day.day, qi_iqd: qiIqd, zain_iqd: zainIqd, note: note.trim() || null });
      }}
    >
      <p className="text-[13px] text-foreground/70">
        {t(
          "Open both apps, add up what came in this day, and type it. Nothing came: type 0.",
          "افتح التطبيقين، اجمع اللي دخل بهذا اليوم، واكتبه. إذا ما دخل شي اكتب 0.",
        )}
      </p>
      <table className="w-full max-w-2xl text-sm">
        <thead>
          <tr className="text-left text-[13px] text-foreground/70">
            <th className="pb-2 font-semibold">{t("App", "التطبيق")}</th>
            <th className="pb-2 text-right font-semibold">{t("Approved here", "موافق عليه هنا")}</th>
            <th className="pb-2 text-right font-semibold">{t("In the app", "بالتطبيق")}</th>
            <th className="pb-2 text-right font-semibold">{t("Difference", "الفرق")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-[var(--card-border)]">
              <td className="py-2 text-foreground">{row.label}</td>
              <td className="py-2 text-right tabular-nums">{formatIQD(row.ours)}</td>
              <td className="py-2 text-right">
                <input
                  value={row.typed}
                  onChange={(e) => row.set(e.target.value)}
                  inputMode="numeric"
                  aria-label={t(`${row.label}: what the app says, IQD`, `${row.label}: شكد يكول التطبيق، بالدينار`)}
                  aria-invalid={row.typed !== "" && row.read === null}
                  className={cn(BOX, "w-36 text-right", row.typed !== "" && row.read === null && "border-[var(--ink-red)]")}
                />
              </td>
              <td className={cn("py-2 text-right font-semibold tabular-nums", row.read !== null && row.read !== row.ours && "text-[var(--ink-amber)]")}>
                {row.read === null ? "-" : signed(row.read - row.ours)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ready && <GapLine gap={qiIqd + zainIqd - oursTotal(day)} day={day} />}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={CLOSE_NOTE_MAX}
          placeholder={t("Write a note (you can leave it empty)", "اكتب ملاحظة (تكدر تتركها فارغة)")}
          aria-label={t("Note", "ملاحظة")}
          className={cn(BOX, "min-w-[16rem] flex-1 text-[14px]")}
        />
        <button
          type="submit"
          disabled={!ready || saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-[14px] font-semibold text-background hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
          {t("Close the day", "سكّر اليوم")}
        </button>
      </div>
    </form>
  );
}

function Figures({ ours, apps }: { ours: number; apps: number }) {
  const t = useT();
  const gap = apps - ours;
  const parts = [
    { label: t("Approved here", "موافق عليه هنا"), value: formatIQD(ours), ink: "text-foreground" },
    { label: t("Qi and Zain Cash say", "Qi و Zain Cash يكولون"), value: formatIQD(apps), ink: "text-foreground" },
    { label: t("Difference", "الفرق"), value: signed(gap), ink: gap === 0 ? "text-[var(--ink-green)]" : "text-[var(--ink-amber)]" },
  ];
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="close-figures">
      {parts.map((part) => (
        <div key={part.label} className="rounded-xl bg-foreground/[0.04] px-4 py-3">
          <dt className="text-[13px] text-foreground/70">{part.label}</dt>
          <dd className={cn("text-[22px] font-semibold tabular-nums", part.ink)}>{part.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function GapLine({ gap, day }: { gap: number; day: DayClose }) {
  const t = useT();
  const words = gapWords(gap, day.ours, useConsoleLang());
  return (
    <p
      data-testid="close-gap"
      className={cn(
        "flex items-start gap-2 rounded-xl px-3 py-2 text-[14px] font-medium",
        words ? "bg-amber-500/12 text-[var(--ink-amber)]" : "bg-emerald-500/10 text-[var(--ink-green)]",
      )}
    >
      {words ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
      <span>{words ?? t("It matches.", "مطابق.")}</span>
    </p>
  );
}
