"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BellRing, CheckCircle2, Loader2, Smartphone, Sunrise, Power } from "lucide-react";
import { EmptyState, IconTile, MeterRow, Panel, ToneChip } from "@/components/shared/kit";
import { useSupportPush } from "@/hooks/use-support-push";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { pageNameAr } from "@/lib/admin-menu";
import { FEW_OPENS, RULE_DAYS, type PageOpenLine, type PageOpenSummary } from "@/lib/page-open-summary";
import { PARTS, partName, type Part } from "@/lib/system-status";
import { lastedWords, type Incident } from "@/lib/system-status-board";
import { cn } from "@/lib/utils";

const BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-60";
const DARK_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#1E1E1E] px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#2D2D2D] disabled:bg-foreground/10 disabled:text-foreground/60 dark:bg-white dark:text-[#1E1E1E] dark:disabled:bg-foreground/10 dark:disabled:text-foreground/60";

/** The red stretches of the last 35 days, newest first: open ones on top in red, fixed ones grey. */
export function IncidentsPanel({ incidents, nowMs }: { incidents: Incident[]; nowMs: number }) {
  const lang = useConsoleLang();
  const t = useT();
  const now = new Date(nowMs);
  return (
    <Panel title={t("What happened lately", "شنو صار هالفترة")} aside={<span className="name-dir text-xs text-foreground/70">{t("35 days", "35 يوم")}</span>}>
      {incidents.length === 0 ? (
        <EmptyState icon={CheckCircle2} title={t("Nothing stopped", "ماكو شي وكف")}>
          {t("A part that stops shows here, with when it started and how long it lasted.", "أي جزء يوكف يطلع هنا، وياه وكت ما بدا وشكد طوّل.")}
        </EmptyState>
      ) : (
        <ol className="space-y-3">
          {incidents.map((incident) => {
            const open = incident.ended_at === null;
            const started = Date.parse(incident.started_at);
            // A red stretch of orders ends with an order or with its busy hour, so it is never called fixed.
            const meta = open
              ? `${formatDayTime(incident.started_at, now, lang)} · ${t("still open", "بعده واكف")}`
              : `${formatDayTime(incident.started_at, now, lang)} · ${t("lasted", "طوّل")} ${lastedWords(started, Date.parse(incident.ended_at ?? incident.started_at), lang)}${incident.part === "orders" ? "" : ` · ${t("fixed", "تصلّح")}`}`;
            return (
              <li key={`${incident.part}-${incident.started_at}`} className="flex items-start gap-3">
                <span
                  className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", open ? "bg-red-500 dark:bg-red-400" : "bg-foreground/25")}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {partName(incident.part, lang)}
                    {lang === "en" && <span className="font-normal text-foreground/80">, {incident.fact}</span>}
                  </p>
                  {/* The reason is stored in English only. */}
                  {lang === "ar" && incident.fact && (
                    <p lang="en" className="text-xs text-foreground/80">
                      {incident.fact}
                    </p>
                  )}
                  <p className="text-xs text-foreground/70">{meta}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/** Super admins' tools on the alerts card: a test alert, and what it found. */
export interface TestAlertTools {
  onSend: () => void;
  sending: boolean;
  /** true: queued for at least one phone; false: no super admin has alerts on a device; null: not sent yet. */
  result: boolean | null;
}

/** Who hears about a red part, and how: the rules Ali chose (q4), and this device's alerts switch. */
export function AlertsPanel({ test }: { test?: TestAlertTools }) {
  const t = useT();
  const device = useSupportPush();
  const deviceOn = device.state === "on";

  return (
    <Panel title={t("Who gets the alert", "منو يوصله التنبيه")}>
      <ul className="space-y-3">
        <li className="flex items-start gap-3">
          <IconTile icon={BellRing} tone="red" size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{t("Super admins, on the phone", "السوبر أدمن، عالموبايل")}</p>
            <p className="text-xs text-foreground/70">
              {t(
                "Red only. Once per part per hour, and once when it works again.",
                "بس الأحمر. مرة وحدة لكل جزء بالساعة، ومرة لمن يرجع يشتغل.",
              )}
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3">
          <IconTile icon={Sunrise} tone="amber" size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{t("Morning brief, at 09:00", "ملخص الصبح، الساعة 9")}</p>
            <p className="text-xs text-foreground/70">
              {t(
                "Yesterday's new shops, orders, sales and money added, today's trials and receipts, and this page in one line.",
                "متاجر البارحة الجديدة والطلبات والمبيعات والفلوس المضافة، وتجارب اليوم والوصولات، وهالصفحة بسطر واحد.",
              )}
            </p>
          </div>
        </li>
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--card-border)] pt-4">
        {device.state === "on" || device.state === "off" ? (
          <button
            type="button"
            className={deviceOn ? BUTTON : DARK_BUTTON}
            disabled={device.busy}
            onClick={() =>
              void (deviceOn ? device.turnOff() : device.turnOn()).then(
                () => toast.success(deviceOn ? t("Alerts off on this device.", "التنبيهات انطفت بهالجهاز.") : t("Alerts on for this device.", "التنبيهات اشتغلت بهالجهاز.")),
                (error: unknown) => toast.error(error instanceof Error ? error.message : t("Could not change alerts.", "ما كدرنا نغير التنبيهات.")),
              )
            }
          >
            {device.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Smartphone className="h-4 w-4" aria-hidden="true" />}
            {deviceOn ? t("Alerts on, this device", "التنبيهات شغالة بهالجهاز") : t("Turn on alerts here", "شغّل التنبيهات هنا")}
          </button>
        ) : (
          device.state !== "checking" && (
            <p className="text-xs text-foreground/70">
              {device.state === "blocked"
                ? t("Alerts are blocked for this site in the browser.", "التنبيهات مسدودة لهالموقع بالمتصفح.")
                : t("This browser cannot get alerts.", "هالمتصفح ما يستلم تنبيهات.")}
            </p>
          )
        )}
        {test && (
          <button type="button" className={BUTTON} disabled={test.sending} onClick={test.onSend}>
            {test.sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("Send a test alert", "دز تنبيه تجربة")}
          </button>
        )}
      </div>
      {test && test.result !== null && (
        <p role="status" className={cn("mt-2 text-xs", test.result ? "text-[var(--ink-green)]" : "text-[var(--ink-amber)]")}>
          {test.result
            ? t("Sent. It should ring on every super admin's phone within a minute.", "انرسل. لازم يرن على موبايل كل سوبر أدمن خلال دقيقة.")
            : t("Not sent: no super admin has alerts on a device yet.", "ما انرسل: ولا سوبر أدمن مشغل التنبيهات على جهاز.")}
        </p>
      )}
    </Panel>
  );
}

/** Super admins' switch for a part that is off on purpose. */
export interface SwitchTools {
  onSwitch: (part: Part, off: boolean, note: string) => void;
  switching: boolean;
}

/**
 * Parts switched off on purpose (grey, never an alert), and the way to switch
 * one off or back on. WhatsApp is off since 14 Dec, on purpose.
 */
export function OffPanel({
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
  const canTurnOff = PARTS.filter((p) => !offParts.has(p));
  const [picked, setPicked] = useState<Part | "">("");
  const [note, setNote] = useState("");

  return (
    <Panel title={t("Off on purpose", "مطفي عن قصد")} aside={<ToneChip tone="grey">{t("No alerts", "بلا تنبيهات")}</ToneChip>}>
      {off.length === 0 ? (
        <p className="text-sm text-foreground/70">{t("Every part is watched.", "كل الأجزاء تحت المراقبة.")}</p>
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
                <button
                  type="button"
                  className={cn(BUTTON, "shrink-0 whitespace-nowrap")}
                  disabled={tools.switching}
                  onClick={() => tools.onSwitch(o.part, false, "")}
                >
                  <Power className="h-4 w-4" aria-hidden="true" />
                  {t("Watch again", "رجّع راقبه")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {tools && canTurnOff.length > 0 && (
        <form
          className="mt-4 grid gap-2 border-t border-[var(--card-border)] pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (picked === "") return;
            tools.onSwitch(picked, true, note.trim());
            setPicked("");
            setNote("");
          }}
        >
          <label className="text-xs text-foreground/70" htmlFor="status-off-part">
            {t("Switch a part off on purpose", "اطفي جزء عن قصد")}
          </label>
          <select
            id="status-off-part"
            value={picked}
            onChange={(event) => setPicked(event.target.value as Part | "")}
            className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground"
          >
            <option value="">{t("Pick a part", "اختار جزء")}</option>
            {canTurnOff.map((part) => (
              <option key={part} value={part}>
                {partName(part, lang)}
              </option>
            ))}
          </select>
          <input
            value={note}
            maxLength={200}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("Why, in a few words", "ليش، بكم كلمة")}
            className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground placeholder:text-foreground/60"
          />
          <button type="submit" className={DARK_BUTTON} disabled={picked === "" || tools.switching}>
            {tools.switching && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("Switch off", "اطفيه")}
          </button>
        </form>
      )}
    </Panel>
  );
}

/** The barely opened pages shown before "more". */
const FEW_SHOWN = 6;

/**
 * Which pages staff open (the page-open rule): the most opened, and the menu
 * pages under 5 opens in two weeks, to fix or fold into another page.
 */
export function PageOpensPanel({ summary, failed }: { summary: PageOpenSummary | null; failed: boolean }) {
  const t = useT();
  const lang = useConsoleLang();
  const [allFew, setAllFew] = useState(false);
  const nameOf = (line: PageOpenLine) => (lang === "ar" ? pageNameAr(line.page) : null) ?? line.label;
  const few = summary?.few ?? [];
  const shownFew = allFew ? few : few.slice(0, FEW_SHOWN);
  const top = summary?.pages.slice(0, 8) ?? [];
  const max = top[0]?.opens ?? 0;

  return (
    <Panel title={t("Pages staff open", "الصفحات اللي يفتحها الفريق")} aside={<span className="name-dir text-xs text-foreground/70">{t(`${RULE_DAYS} days`, `${RULE_DAYS} يوم`)}</span>}>
      {summary === null && failed ? (
        <p className="text-sm text-[var(--ink-red)]">{t("Could not load the counts.", "ما كدرنا نقرا العد.")}</p>
      ) : summary === null ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-foreground/50" aria-hidden="true" />
        </div>
      ) : top.length === 0 ? (
        <p className="text-sm text-foreground/70">{t("Counting starts with the next page opened.", "العد يبدي من أول صفحة تنفتح.")}</p>
      ) : (
        <>
          <div>
            {top.map((line) => (
              <MeterRow
                key={line.page}
                label={nameOf(line)}
                labelTitle={line.people.length > 0 ? `${nameOf(line)}: ${line.people.join(", ")}` : nameOf(line)}
                value={line.opens}
                max={max}
              />
            ))}
          </div>
          <div className="mt-3 border-t border-[var(--card-border)] pt-3">
            {!summary.ruleReady ? (
              <p className="text-xs text-foreground/70">
                {t(
                  `Pages under ${FEW_OPENS} opens show here once two weeks are counted.`,
                  `الصفحات اللي تنفتح أقل من ${FEW_OPENS} مرات تطلع هنا بعد ما نعد أسبوعين.`,
                )}
              </p>
            ) : few.length === 0 ? (
              <p className="text-xs text-[var(--ink-green)]">{t("Every menu page is used.", "كل صفحات القائمة مستعملة.")}</p>
            ) : (
              <>
                <p className="mb-1.5 text-xs font-semibold text-foreground/80">
                  {t(`Under ${FEW_OPENS} opens: fix or fold into another page`, `أقل من ${FEW_OPENS} مرات: صلّحها أو ادمجها بصفحة ثانية`)}
                </p>
                <ul className="flex flex-wrap gap-1.5">
                  {shownFew.map((line) => (
                    <li key={line.page}>
                      <ToneChip tone="grey" title={line.page}>
                        <span className="name-dir">{nameOf(line)}</span>
                        <span className="tabular-nums">{line.opens}</span>
                      </ToneChip>
                    </li>
                  ))}
                  {few.length > FEW_SHOWN && (
                    <li>
                      <button
                        type="button"
                        aria-expanded={allFew}
                        onClick={() => setAllFew(!allFew)}
                        className="rounded-full px-2.5 py-1 text-xs font-semibold text-foreground underline-offset-2 hover:underline"
                      >
                        {allFew ? t("Show less", "أقل") : t(`${few.length - FEW_SHOWN} more`, `${few.length - FEW_SHOWN} بعد`)}
                      </button>
                    </li>
                  )}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
