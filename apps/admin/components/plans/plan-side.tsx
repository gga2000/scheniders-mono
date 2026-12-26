"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Check, Loader2, Minus, Plus, Undo2, X } from "lucide-react";
import { Panel, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT, type Translate } from "@/lib/console-lang";
import { formatCount, formatUntilDay, formatWhen } from "@/lib/format";
import {
  EDITABLE_PLANS,
  PRICE_FIELDS,
  cellKey,
  fieldName,
  limitWords,
  planWord,
  refusalWords,
  toolName,
  type ApplyAnswer,
  type ChangeEffect,
  type EditablePlan,
  type LimitField,
  type PendingChange,
  type PlanBoard,
} from "@/lib/plan-control";
import { cn } from "@/lib/utils";
import { changeCount, shopCount } from "./counts";
import { InkButton, QuietButton } from "./plan-buttons";
import type { PlanCell } from "./plans-matrix";

/** Steps the database holds each field to (plan_control_field_ok). */
const STEP: Record<LimitField, number> = {
  base_price_iqd: 250,
  order_price_iqd: 5,
  max_team_members: 1,
  max_products: 10,
  monthly_screenshot_reads: 1,
  monthly_prime_statements: 1,
};

/** Fields where "no limit" is a choice, and how it is written. */
const NO_LIMIT: Partial<Record<LimitField, -1 | null>> = {
  max_team_members: -1,
  max_products: -1,
  monthly_screenshot_reads: null,
  monthly_prime_statements: null,
};

export type DryRun = (changes: PendingChange[]) => Promise<ApplyAnswer>;

/** Asks the database what `changes` would touch, again each time they change. */
function useDryRun(changes: PendingChange[], dryRun: DryRun): { answer: ApplyAnswer | null; loading: boolean } {
  // The JSON is the changes' identity: callers build a new array each render.
  const key = JSON.stringify(changes);
  const [state, setState] = useState<{ key: string; answer: ApplyAnswer | null }>({ key: "", answer: null });
  useEffect(() => {
    const list = JSON.parse(key) as PendingChange[];
    if (list.length === 0) return;
    let live = true;
    const timer = window.setTimeout(() => {
      dryRun(list)
        .then((answer) => live && setState({ key, answer }))
        .catch(() => live && setState({ key, answer: { success: false, error: "failed" } }));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key, dryRun]);
  return { answer: state.key === key ? state.answer : null, loading: changes.length > 0 && state.key !== key };
}

/** The lines that say what one change touches. */
export function EffectLines({ effect, t, nowMs }: { effect: ChangeEffect; t: Translate; nowMs: number }) {
  const lang = useConsoleLang();
  if (effect.kind === "feature") {
    const gain = effect.gain ?? 0;
    const lose = effect.lose ?? 0;
    return (
      <ul className="space-y-1.5 text-[13px] text-foreground/80">
        {gain > 0 && <li className="name-dir">{t(`${shopCount(gain, t)} ${gain === 1 ? "gets" : "get"} it now.`, `تنفتح هسه لـ ${shopCount(gain, t)}.`)}</li>}
        {lose > 0 && (
          <li className="name-dir font-semibold text-[var(--ink-red)]">
            {t(`${shopCount(lose, t)} ${lose === 1 ? "loses" : "lose"} it now. What they made with it stays; they cannot add more.`,
              `تنقفل هسه على ${shopCount(lose, t)}. اللي سووه بيها يبقى، بس ما يكدرون يضيفون.`)}
          </li>
        )}
        {gain === 0 && lose === 0 && <li className="name-dir">{t("No shop changes today.", "ولا متجر يتغير اليوم.")}</li>}
        <li className="name-dir text-foreground/70">{t("Shops trying it keep it until their try ends.", "المتاجر اللي دتجربها تبقى عدهم لحد ما تخلص التجربة.")}</li>
      </ul>
    );
  }
  if (effect.from === "next_renewal") {
    return (
      <ul className="space-y-1.5 text-[13px] text-foreground/80">
        <li className="name-dir text-[15px] font-semibold text-foreground">
          {t(`Touches ${shopCount(effect.shops ?? 0, t)}`, `يلمس ${shopCount(effect.shops ?? 0, t)}`)}
          {(effect.paying ?? 0) > 0 && (
            <span className="font-normal text-foreground/70">{t(`, ${formatCount(effect.paying ?? 0)} paying`, `، ${formatCount(effect.paying ?? 0)} يدفعون`)}</span>
          )}
        </li>
        <li className="name-dir">{t("Each shop pays the new price from its own next renewal. Nobody is charged today.", "كل متجر يدفع السعر الجديد من تجديده الجاي. محد ينسحب منه شي اليوم.")}</li>
        {effect.first_renewal && (
          <li className="flex items-center gap-1.5 text-foreground/70">
            <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="name-dir">
              {t(`First shop meets it ${formatUntilDay(effect.first_renewal, new Date(nowMs), "en")}`, `أول متجر يوصله ${formatUntilDay(effect.first_renewal, new Date(nowMs), lang)}`)}
            </span>
          </li>
        )}
      </ul>
    );
  }
  const over = effect.over ?? 0;
  return (
    <ul className="space-y-1.5 text-[13px] text-foreground/80">
      <li className="name-dir text-[15px] font-semibold text-foreground">
        {t(`Touches ${shopCount(effect.shops ?? 0, t)}, from now`, `يلمس ${shopCount(effect.shops ?? 0, t)}، من هسه`)}
      </li>
      {over > 0 && (
        <li className="name-dir font-semibold text-[var(--ink-amber)]">
          {t(`${formatCount(over)} already ${over === 1 ? "has" : "have"} more. They keep it; they cannot add more.`, `${formatCount(over)} عدهم أكثر من هيج. يبقى عدهم، بس ما يضيفون.`)}
        </li>
      )}
    </ul>
  );
}

function changeTitle(change: PendingChange, t: Translate, lang: "ar" | "en"): string {
  if (change.kind === "feature") return t(`Where ${toolName(change.key, t)} opens`, `وين تنفتح ${toolName(change.key, t)}`);
  return t(`${planWord(change.plan, lang)}: ${fieldName(change.field, t)}`, `${planWord(change.plan, lang)}: ${fieldName(change.field, t)}`);
}

/**
 * The side card while a cell is open (screen 7's "Change the Team price"):
 * the old value struck through, the new one, what it touches, and Add.
 */
export function CellEditor({
  board,
  cell,
  pending,
  dryRun,
  nowMs,
  onPut,
  onDrop,
  onClose,
}: {
  board: PlanBoard;
  cell: PlanCell;
  pending: ReadonlyMap<string, PendingChange>;
  dryRun: DryRun;
  nowMs: number;
  onPut: (change: PendingChange) => void;
  onDrop: (key: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();

  if (cell.kind === "feature") {
    const feature = board.features.find((f) => f.key === cell.key);
    if (!feature) return null;
    const key = cellKey({ kind: "feature", key: cell.key, min_plan: feature.min_plan });
    const waiting = pending.get(key);
    return (
      <FeatureEditor
        title={t(`Where ${toolName(cell.key, t)} opens`, `وين تنفتح ${toolName(cell.key, t)}`)}
        current={feature.min_plan}
        start={waiting?.kind === "feature" ? waiting.min_plan : feature.min_plan}
        trying={feature.overrides.length}
        dryRun={dryRun}
        nowMs={nowMs}
        onPut={(min) => (min === feature.min_plan ? onDrop(key) : onPut({ kind: "feature", key: cell.key, min_plan: min }))}
        onClose={onClose}
        t={t}
        lang={lang}
        featureKey={cell.key}
      />
    );
  }

  const plan = board.plans.find((p) => p.plan === cell.plan);
  if (!plan) return null;
  const now = plan[cell.field];
  const key = cellKey({ kind: "limit", plan: cell.plan, field: cell.field, value: null });
  const waiting = pending.get(key);
  return (
    <LimitEditor
      key={key}
      title={
        cell.field === "base_price_iqd"
          ? t(`Change the ${planWord(cell.plan, "en")} price`, `غير سعر ${planWord(cell.plan, "ar")}`)
          : `${planWord(cell.plan, lang)}: ${fieldName(cell.field, t)}`
      }
      plan={cell.plan}
      field={cell.field}
      current={now}
      start={waiting?.kind === "limit" ? waiting.value : now}
      dryRun={dryRun}
      nowMs={nowMs}
      onPut={(value) => (value === now ? onDrop(key) : onPut({ kind: "limit", plan: cell.plan, field: cell.field, value }))}
      onClose={onClose}
    />
  );
}

function LimitEditor({
  title,
  plan,
  field,
  current,
  start,
  dryRun,
  nowMs,
  onPut,
  onClose,
}: {
  title: string;
  plan: EditablePlan;
  field: LimitField;
  current: number | null;
  start: number | null;
  dryRun: DryRun;
  nowMs: number;
  onPut: (value: number | null) => void;
  onClose: () => void;
}) {
  const t = useT();
  const noLimitValue = NO_LIMIT[field];
  const canBeUnlimited = noLimitValue !== undefined;
  const isUnlimited = (v: number | null) => v === null || v < 0;
  const [unlimited, setUnlimited] = useState(isUnlimited(start));
  const [text, setText] = useState(isUnlimited(start) ? "" : String(start));
  const step = STEP[field];
  const typed = Number(text.replace(/[^\d]/g, ""));
  const value: number | null = unlimited ? (noLimitValue ?? null) : text.trim() === "" ? null : typed;
  const offStep = !unlimited && value !== null && value % step !== 0;
  const same = value === current || (isUnlimited(value) && isUnlimited(current) && unlimited);
  const draft = useMemo<PendingChange[]>(
    () => (same || value === null || offStep ? [] : [{ kind: "limit", plan, field, value }]),
    [same, value, offStep, plan, field],
  );
  const { answer, loading } = useDryRun(draft, dryRun);
  const effect = answer?.success ? answer.changes[0] : undefined;
  const refused = answer && !answer.success ? answer.error : null;

  const bump = (by: number) => {
    const base = Number.isFinite(typed) && text.trim() !== "" ? typed : 0;
    setUnlimited(false);
    setText(String(Math.max(0, base + by * step)));
  };

  return (
    <Panel title={title} aside={<CloseButton onClose={onClose} />}>
      <div className="flex items-baseline gap-3">
        <span className="text-[15px] tabular-nums text-foreground/70 line-through">{limitWords(field, current, t)}</span>
        <ArrowRight className="h-4 w-4 self-center text-foreground/40" aria-hidden />
        <span className="text-[22px] font-semibold tabular-nums text-foreground">{value === null && !unlimited ? "…" : limitWords(field, value, t)}</span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <QuietButton aria-label={t("Less", "أقل")} onClick={() => bump(-1)} className="h-10 w-10 p-0">
          <Minus className="h-4 w-4" />
        </QuietButton>
        <input
          inputMode="numeric"
          value={unlimited ? "" : text}
          placeholder={unlimited ? t("No limit", "بلا حد") : ""}
          onChange={(e) => {
            setUnlimited(false);
            setText(e.target.value.replace(/[^\d]/g, ""));
          }}
          aria-label={fieldName(field, t)}
          className="h-10 min-w-0 flex-1 rounded-2xl border border-[var(--card-border)] bg-white px-3 text-center text-[16px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-[#1E1E1E] dark:bg-white/5"
        />
        <QuietButton aria-label={t("More", "أكثر")} onClick={() => bump(1)} className="h-10 w-10 p-0">
          <Plus className="h-4 w-4" />
        </QuietButton>
      </div>
      {canBeUnlimited && (
        <label className="mt-3 flex items-center gap-2 text-[13px] text-foreground/80">
          <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} className="h-4 w-4 accent-[#1E1E1E]" />
          {t("No limit", "بلا حد")}
        </label>
      )}
      {offStep && (
        <p className="name-dir mt-2 text-[13px] text-[var(--ink-amber)]">
          {t(`Goes in steps of ${formatCount(step)}.`, `يمشي ${formatCount(step)} بـ ${formatCount(step)}.`)}
        </p>
      )}

      <div className="mt-4 min-h-[72px] rounded-2xl bg-foreground/[0.04] p-3">
        {same ? (
          <p className="name-dir text-[13px] text-foreground/70">{t("Type a new value to see who it touches.", "اكتب رقم جديد حتى تشوف منو يلمس.")}</p>
        ) : loading ? (
          <p className="flex items-center gap-2 text-[13px] text-foreground/70">
            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
            {t("Counting the shops…", "دنحسب المتاجر…")}
          </p>
        ) : refused ? (
          <p className="name-dir text-[13px] text-[var(--ink-red)]">{refusalWords(refused, t)}</p>
        ) : effect ? (
          <EffectLines effect={effect} t={t} nowMs={nowMs} />
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        <QuietButton onClick={onClose}>{t("Cancel", "إلغاء")}</QuietButton>
        <InkButton disabled={!effect && !same} onClick={() => onPut(value)}>
          {same ? t("Keep as it is", "خليه مثل ما هو") : t("Add to the changes", "ضيفه للتغييرات")}
        </InkButton>
      </div>
      {PRICE_FIELDS.has(field) && (
        <p className="name-dir mt-3 text-[13px] text-foreground/70">{t("This month stays as it is for every shop.", "هالشهر يبقى مثل ما هو لكل المتاجر.")}</p>
      )}
    </Panel>
  );
}

function FeatureEditor({
  title,
  featureKey,
  current,
  start,
  trying,
  dryRun,
  nowMs,
  onPut,
  onClose,
  t,
  lang,
}: {
  title: string;
  featureKey: string;
  current: EditablePlan;
  start: EditablePlan;
  trying: number;
  dryRun: DryRun;
  nowMs: number;
  onPut: (min: EditablePlan) => void;
  onClose: () => void;
  t: Translate;
  lang: "ar" | "en";
}) {
  const [min, setMin] = useState<EditablePlan>(start);
  const draft = useMemo<PendingChange[]>(() => (min === current ? [] : [{ kind: "feature", key: featureKey, min_plan: min }]), [min, current, featureKey]);
  const { answer, loading } = useDryRun(draft, dryRun);
  const effect = answer?.success ? answer.changes[0] : undefined;

  return (
    <Panel title={title} aside={<CloseButton onClose={onClose} />}>
      <p className="name-dir mb-2 text-[13px] text-foreground/70">{t("Opens from this plan up:", "تنفتح من هالباقة وفوك:")}</p>
      <div role="radiogroup" aria-label={t("Lowest plan", "أقل باقة")} data-slide-pick="" className="grid grid-cols-3 gap-1 rounded-2xl bg-foreground/[0.05] p-1 [--pick-bg:#1E1E1E] dark:[--pick-bg:white] [--pick-radius:12px]">
        {EDITABLE_PLANS.map((plan) => (
          <button
            key={plan}
            type="button"
            role="radio"
            aria-checked={min === plan}
            onClick={() => setMin(plan)}
            className={cn(
              "rounded-xl px-2 py-2 text-[13px] font-semibold transition-colors",
              min === plan ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "text-foreground/70 hover:bg-foreground/5",
            )}
          >
            {planWord(plan, lang)}
            {plan === current && <span className="block text-[13px] font-normal opacity-70">{t("now", "هسه")}</span>}
          </button>
        ))}
      </div>
      {trying > 0 && (
        <ToneChip tone="violet" className="mt-3">
          {t(`${shopCount(trying, t)} trying it`, `تجربة عند ${shopCount(trying, t)}`)}
        </ToneChip>
      )}
      <div className="mt-4 min-h-[72px] rounded-2xl bg-foreground/[0.04] p-3">
        {min === current ? (
          <p className="name-dir text-[13px] text-foreground/70">{t("Pick another plan to see who it touches.", "اختار باقة ثانية حتى تشوف منو يلمس.")}</p>
        ) : loading ? (
          <p className="flex items-center gap-2 text-[13px] text-foreground/70">
            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
            {t("Counting the shops…", "دنحسب المتاجر…")}
          </p>
        ) : effect ? (
          <EffectLines effect={effect} t={t} nowMs={nowMs} />
        ) : answer && !answer.success ? (
          <p className="name-dir text-[13px] text-[var(--ink-red)]">{refusalWords(answer.error, t)}</p>
        ) : null}
      </div>
      <div className="mt-4 flex items-center justify-end gap-2">
        <QuietButton onClick={onClose}>{t("Cancel", "إلغاء")}</QuietButton>
        <InkButton disabled={min !== current && !effect} onClick={() => onPut(min)}>
          {min === current ? t("Keep as it is", "خليه مثل ما هو") : t("Add to the changes", "ضيفه للتغييرات")}
        </InkButton>
      </div>
    </Panel>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onClose} aria-label={t("Close", "سد")} className="rounded-full p-1.5 text-foreground/60 hover:bg-foreground/5 hover:text-foreground">
      <X className="h-4 w-4" />
    </button>
  );
}

/**
 * Review before saving: every change with what it touches, the reason for the
 * log, and one Save. The database checks everything again on save.
 */
export function ReviewCard({
  changes,
  dryRun,
  nowMs,
  saving,
  refusal,
  onSave,
  onDrop,
  onClose,
}: {
  changes: PendingChange[];
  dryRun: DryRun;
  nowMs: number;
  saving: boolean;
  refusal: string | null;
  onSave: (reason: string) => void;
  onDrop: (key: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [reason, setReason] = useState("");
  const { answer, loading } = useDryRun(changes, dryRun);
  const effects = answer?.success ? answer.changes : [];
  const touched = effects.reduce((most, e) => Math.max(most, e.shops ?? 0, (e.gain ?? 0) + (e.lose ?? 0)), 0);
  const reasonOk = reason.trim().length >= 3;

  return (
    <Panel title={t(`Review ${changeCount(changes.length, t)}`, `راجع ${changeCount(changes.length, t)}`)} aside={<CloseButton onClose={onClose} />}>
      <ol className="space-y-3">
        {changes.map((change) => {
          const effect = effects.find((e) =>
            change.kind === "feature" ? e.kind === "feature" && e.key === change.key : e.kind === "limit" && e.plan === change.plan && e.field === change.field,
          );
          return (
            <li key={cellKey(change)} className="rounded-2xl border border-[var(--card-border)] p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="name-dir text-[14px] font-semibold text-foreground">{changeTitle(change, t, lang)}</p>
                <button type="button" onClick={() => onDrop(cellKey(change))} aria-label={t("Take it out", "شيله")} className="rounded-full p-1 text-foreground/70 hover:bg-foreground/5 hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="name-dir mb-2 text-[13px] tabular-nums text-foreground/70">
                {change.kind === "feature"
                  ? t(`Opens from ${planWord(change.min_plan, "en")}`, `تنفتح من ${planWord(change.min_plan, "ar")}`)
                  : limitWords(change.field, change.value, t)}
              </p>
              {effect ? <EffectLines effect={effect} t={t} nowMs={nowMs} /> : loading ? <div className="h-4 w-2/3 animate-pulse rounded bg-foreground/10 motion-reduce:animate-none" /> : null}
            </li>
          );
        })}
      </ol>
      {answer && !answer.success && <p className="name-dir mt-3 text-[13px] text-[var(--ink-red)]">{refusalWords(answer.error, t)}</p>}

      <label className="mt-4 block">
        <span className="text-[13px] font-semibold text-foreground">{t("Why? (kept in the log)", "ليش؟ (ينحفظ بالسجل)")}</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, 300))}
          rows={2}
          className="name-dir mt-1 w-full resize-none rounded-2xl border border-[var(--card-border)] bg-white p-3 text-[14px] outline-none focus:ring-2 focus:ring-[#1E1E1E] dark:bg-white/5"
          placeholder={t("e.g. Team grows to 29,000 from January", "مثلاً تيم يصير 29,000 من كانون الثاني")}
        />
      </label>
      {refusal && <p className="name-dir mt-2 text-[13px] text-[var(--ink-red)]">{refusal}</p>}
      <div className="mt-4 flex items-center justify-end gap-2">
        <QuietButton onClick={onClose}>{t("Back", "رجوع")}</QuietButton>
        <InkButton disabled={!reasonOk || saving || loading || !answer?.success} onClick={() => onSave(reason.trim())}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Check className="h-4 w-4" />}
          {touched > 0 ? t(`Change for ${shopCount(touched, t)}`, `غيّر لـ ${shopCount(touched, t)}`) : t("Save", "احفظ")}
        </InkButton>
      </div>
    </Panel>
  );
}

/** The changes saved so far, newest first; the newest one can be undone. */
export function HistoryCard({
  board,
  nowMs,
  undoing,
  undoCheck,
  failed,
  onUndo,
  onConfirmUndo,
  onClose,
}: {
  board: PlanBoard;
  nowMs: number;
  undoing: boolean;
  /** What putting the newest change back would touch, once asked. */
  undoCheck: ApplyAnswer | null;
  /** The red line when the check or the undo got no answer. */
  failed: string | null;
  onUndo: (id: number) => void;
  onConfirmUndo: (id: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const newest = board.history[0];
  return (
    <Panel title={t("History of changes", "سجل التغييرات")} aside={<CloseButton onClose={onClose} />}>
      {board.history.length === 0 ? (
        <p className="name-dir text-[13px] text-foreground/70">{t("Nothing changed on this page yet.", "بعد ما تغير شي من هالصفحة.")}</p>
      ) : (
        <ol className="space-y-3">
          {board.history.map((row) => (
            <li key={row.id} className={cn("rounded-2xl border border-[var(--card-border)] p-3", row.undone_by && "opacity-60")}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] text-foreground/70">
                  <bdi className="font-semibold">{row.actor_name ?? t("Someone", "واحد")}</bdi>
                  <span aria-hidden>·</span>
                  {formatWhen(row.created_at, new Date(nowMs), lang)}
                </p>
                {row.undone_by ? (
                  <ToneChip tone="grey">{t("Undone", "منلغي")}</ToneChip>
                ) : row.undo_of ? (
                  <ToneChip tone="blue">{t(`Undid #${row.undo_of}`, `لغى #${row.undo_of}`)}</ToneChip>
                ) : null}
              </div>
              <p className="name-dir mt-1 text-[14px] text-foreground">{row.reason}</p>
              <ul className="mt-2 space-y-0.5 text-[13px] text-foreground/75">
                {row.changes.map((c, i) => (
                  <li key={i}>
                    {c.kind === "feature"
                      ? t(`${toolName(c.key ?? "", t)}: from ${planWord(String(c.old), "en")} to ${planWord(String(c.new), "en")}`,
                          `${toolName(c.key ?? "", t)}: من ${planWord(String(c.old), "ar")} إلى ${planWord(String(c.new), "ar")}`)
                      : (
                        <>
                          {`${planWord(c.plan ?? "", lang)} · ${fieldName(c.field ?? "", t)}: `}
                          <span className="inline-block [unicode-bidi:isolate]">
                            <bdi>{historyValue(c.field, c.old, t)}</bdi> → <bdi>{historyValue(c.field, c.new, t)}</bdi>
                          </span>
                        </>
                      )}
                  </li>
                ))}
              </ul>
              {newest && row.id === newest.id && !row.undone_by && (
                undoCheck?.success ? (
                  <div className="mt-3 rounded-2xl bg-foreground/[0.04] p-3">
                    <p className="name-dir mb-2 text-[13px] font-semibold text-foreground">{t("Putting it back:", "إذا رجعناه:")}</p>
                    <div className="space-y-2">
                      {undoCheck.changes.map((effect, i) => (
                        <EffectLines key={i} effect={effect} t={t} nowMs={nowMs} />
                      ))}
                    </div>
                    <InkButton className="mt-3" disabled={undoing} onClick={() => onConfirmUndo(row.id)}>
                      {undoing ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Undo2 className="h-4 w-4" />}
                      {t("Undo it", "الغيه")}
                    </InkButton>
                  </div>
                ) : (
                  <>
                    <QuietButton className="mt-3" disabled={undoing} onClick={() => onUndo(row.id)}>
                      {undoing ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Undo2 className="h-4 w-4" />}
                      {t("Undo this change", "الغي هالتغيير")}
                    </QuietButton>
                    {undoCheck && !undoCheck.success && <p className="name-dir mt-2 text-[13px] text-[var(--ink-red)]">{refusalWords(undoCheck.error, t)}</p>}
                  </>
                )
              )}
              {failed && newest && row.id === newest.id && (
                <p role="alert" className="mt-2 text-[13px] text-[var(--ink-red)]">{failed}</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function historyValue(field: string | undefined, value: unknown, t: Translate): string {
  const n = typeof value === "number" ? value : value === null ? null : Number(value);
  if (!field || (n !== null && Number.isNaN(n))) return String(value);
  return limitWords(field as LimitField, n, t);
}
