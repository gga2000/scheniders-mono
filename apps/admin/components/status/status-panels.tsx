"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { BellRing, CheckCircle2, Loader2, Smartphone, Sunrise, type LucideIcon } from "lucide-react";
import { EmptyState, IconTile, MAIN_BUTTON, MeterRow, Panel, QUIET_BUTTON, ToneChip, type Tone } from "@/components/shared/kit";
import { useSupportPush } from "@/hooks/use-support-push";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { pageNameAr } from "@/lib/admin-menu";
import { FEW_OPENS, RULE_DAYS, type PageOpenLine, type PageOpenSummary } from "@/lib/page-open-summary";
import { factLine, partName } from "@/lib/system-status";
import { lastedWords, readDetail, type Incident } from "@/lib/system-status-board";
import { cn } from "@/lib/utils";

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
            const detail = readDetail(incident.detail);
            const reason = detail ? factLine(detail, lang, started) : incident.fact;
            // A red stretch of orders ends with an order or with its busy hour, so it is never called fixed.
            const meta = open
              ? `${formatDayTime(incident.started_at, now, lang)} · ${t("still not working", "بعده واكف")}`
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
                    {lang === "en" && reason && <span className="font-normal text-foreground/80">, {reason}</span>}
                  </p>
                  {/* An old row has its reason in English only. */}
                  {lang === "ar" && reason && (
                    <p lang={detail ? "ar" : "en"} className="text-xs text-foreground/80">
                      {reason}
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

/** Who hears about a red part, and how: the rules Ali chose (q4), each with its own button, and this device's alerts switch. */
export function AlertsPanel({ test }: { test?: TestAlertTools }) {
  const t = useT();
  const device = useSupportPush();

  return (
    <Panel title={t("Who gets the alert", "منو يوصله التنبيه")}>
      <ul className="space-y-4">
        <AlertRow
          icon={BellRing}
          tone="red"
          title={t("Super admins, on the phone", "السوبر أدمن، عالموبايل")}
          note={t("Red only. Once per part per hour, and once when it works again.", "بس الأحمر. مرة وحدة لكل جزء بالساعة، ومرة لمن يرجع يشتغل.")}
        >
          {test && (
            <button type="button" className={cn(QUIET_BUTTON, "mt-2")} disabled={test.sending} aria-busy={test.sending} onClick={test.onSend}>
              {test.sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t("Send all super admins a test", "دز تجربة لكل السوبر أدمن")}
            </button>
          )}
          {test && test.result !== null && (
            <p role="status" className={cn("mt-2 text-xs", test.result ? "text-[var(--ink-green)]" : "text-[var(--ink-amber)]")}>
              {test.result
                ? t("Sent. It should ring on every super admin's phone within a minute.", "انرسل. لازم يرن على موبايل كل سوبر أدمن خلال دقيقة.")
                : t("Not sent: no super admin has alerts on a device yet.", "ما انرسل: ولا سوبر أدمن مشغل التنبيهات على جهاز.")}
            </p>
          )}
        </AlertRow>
        <AlertRow
          icon={Sunrise}
          tone="amber"
          title={t("Morning brief, at 09:00", "ملخص الصبح، الساعة 09:00")}
          note={t(
            "Yesterday's new shops, orders, sales and money added, today's trials and receipts, and this page in one line.",
            "متاجر البارحة الجديدة والطلبات والمبيعات والفلوس المضافة، وتجارب اليوم والوصولات، وهالصفحة بسطر واحد.",
          )}
        />
        <DeviceRow device={device} />
      </ul>
    </Panel>
  );
}

/** One line of the alerts card: who or what rings, when, and its button under the words. */
function AlertRow({ icon, tone, title, note, children }: { icon: LucideIcon; tone: Tone; title: string; note: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <IconTile icon={icon} tone={tone} size="sm" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-foreground/70">{note}</p>
        {children}
      </div>
    </li>
  );
}

/** This device: whether it rings, said in words, and the button that changes it. */
function DeviceRow({ device }: { device: ReturnType<typeof useSupportPush> }) {
  const t = useT();
  if (device.state === "checking") return null;
  const on = device.state === "on";
  const note = {
    on: t("Alerts are on.", "التنبيهات شغالة."),
    off: t("Alerts are off.", "التنبيهات مطفية."),
    blocked: t(
      "The browser blocks alerts for this site. Allow them in the site's settings, then open the page again.",
      "المتصفح ساد التنبيهات لهالموقع. اسمح بيها من إعدادات الموقع، وارجع افتح الصفحة.",
    ),
    // An iPhone gives alerts only to a page opened from the home screen.
    unsupported: (
      <>
        {t("This browser cannot get alerts.", "هالمتصفح ما يستلم تنبيهات.")}{" "}
        <span className="pointer-coarse:hidden">
          {t("Open this page on your phone, add it to the home screen and turn alerts on there.", "افتح الصفحة بموبايلك، ضيفها للشاشة الرئيسية، وشغّل التنبيهات منها.")}
        </span>
        <span className="hidden pointer-coarse:inline">
          {t("Add this page to your home screen, open it from there and turn alerts on.", "ضيف هالصفحة للشاشة الرئيسية، افتحها من هناك، وشغّل التنبيهات.")}
        </span>
      </>
    ),
  }[device.state];
  const failed = (error: unknown) => toast.error(error instanceof Error ? error.message : t("Could not change alerts.", "ما كدرنا نغير التنبيهات."));
  const press = () =>
    void (on
      ? device.turnOff().then(() => toast.success(t("Alerts off on this device.", "التنبيهات انطفت بهالجهاز.")), failed)
      : device.turnOn().then((now) => {
          if (now) toast.success(t("Alerts on for this device.", "التنبيهات اشتغلت بهالجهاز."));
        }, failed));

  return (
    <AlertRow icon={Smartphone} tone="grey" title={t("This device", "هالجهاز")} note={note}>
      {(on || device.state === "off") && (
        <button type="button" className={cn(on ? QUIET_BUTTON : MAIN_BUTTON, "mt-2")} disabled={device.busy} aria-busy={device.busy} onClick={press}>
          {device.busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {on ? t("Turn off alerts", "طفي التنبيهات") : t("Turn on alerts", "شغّل التنبيهات")}
        </button>
      )}
    </AlertRow>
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
