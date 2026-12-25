"use client";

import { useState, type ReactNode } from "react";
import { History, Lock, SlidersHorizontal } from "lucide-react";
import { HeroCell, HeroStrip, PageHead, Panel, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatIQD } from "@/lib/format";
import { EDITABLE_PLANS, cellKey, planWord, type ApplyAnswer, type PendingChange, type PlanBoard } from "@/lib/plan-control";
import { changeCount, shopCount } from "./counts";
import { InkButton, QuietButton } from "./plan-buttons";
import { CellEditor, HistoryCard, ReviewCard, type DryRun } from "./plan-side";
import { PlansMatrix, type PlanCell } from "./plans-matrix";
import { ToolTries, type TryTools } from "./tool-tries";

/** What the page does with the database; the Previews page passes pretend ones. */
export interface PlanActions {
  dryRun: DryRun;
  /** Saves; resolves to the database's answer. */
  save: (changes: PendingChange[], reason: string) => Promise<ApplyAnswer>;
  undoCheck: (id: number) => Promise<ApplyAnswer>;
  undo: (id: number) => Promise<ApplyAnswer>;
  tries: TryTools;
  /** The refusal in words. */
  refusal: (answer: ApplyAnswer) => string | null;
}

type Side = { mode: "cell"; cell: PlanCell } | { mode: "review" } | { mode: "history" } | { mode: "idle" };

/**
 * «Plans and prices» (build plan package 6, screen 7). Only Ali writes. The
 * plans stand side by side; a click on a cell opens it in the side card, which
 * says who the change touches before it is added. Changes wait in the bar at
 * the bottom and are saved together with a reason. A price change reaches
 * each shop at its own next renewal; nobody is charged today.
 */
export function PlansView({
  board,
  nowMs,
  actions,
  langSwitch,
  startSide,
}: {
  board: PlanBoard;
  nowMs: number;
  actions: PlanActions;
  langSwitch?: ReactNode;
  /** The Previews page opens a cell to show the side card. */
  startSide?: { cell: PlanCell; pending?: PendingChange[] };
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [pending, setPending] = useState<ReadonlyMap<string, PendingChange>>(
    () => new Map((startSide?.pending ?? []).map((c) => [cellKey(c), c])),
  );
  const [side, setSide] = useState<Side>(startSide ? { mode: "cell", cell: startSide.cell } : { mode: "idle" });
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoAnswer, setUndoAnswer] = useState<ApplyAnswer | null>(null);
  const [undoFailed, setUndoFailed] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const changes = [...pending.values()];
  const plans = EDITABLE_PLANS.map((p) => board.plans.find((row) => row.plan === p)).filter((p) => p !== undefined);
  const shopsOnPlans = plans.reduce((sum, p) => sum + p.shops, 0);
  const trying = board.features.reduce((sum, f) => sum + f.overrides.length, 0);
  const feeWaiting = plans.reduce((sum, p) => sum + p.fee_until_renewal, 0);

  const put = (change: PendingChange) => {
    setPending((now) => new Map(now).set(cellKey(change), change));
    setSide({ mode: "idle" });
  };
  const drop = (key: string) => {
    setPending((now) => {
      const next = new Map(now);
      next.delete(key);
      return next;
    });
  };

  // The answer never came, or was not one we know: the prices may have changed.
  const maybeSaved = t(
    "It may have been saved. Reload the page and look before trying again.",
    "ممكن انحفظ. حدّث الصفحة وشوف قبل ما تجرّب مرة ثانية.",
  );

  const save = async (reason: string) => {
    setSaving(true);
    setRefusal(null);
    try {
      const answer = await actions.save(changes, reason);
      if (answer.success) {
        setPending(new Map());
        setSide({ mode: "idle" });
        setSavedNote(t(`Saved ${changeCount(changes.length, t)}.`, `انحفظ ${changeCount(changes.length, t)}.`));
      } else setRefusal(actions.refusal(answer));
    } catch {
      setRefusal(maybeSaved);
    } finally {
      setSaving(false);
    }
  };

  const askUndo = async (id: number) => {
    setUndoing(true);
    setUndoFailed(null);
    try {
      setUndoAnswer(await actions.undoCheck(id));
    } catch {
      setUndoFailed(t("Could not check what undoing would touch. Try again.", "ما كدرنا نشوف شنو يلمس الإلغاء. جرّب مرة ثانية."));
    } finally {
      setUndoing(false);
    }
  };
  const confirmUndo = async (id: number) => {
    setUndoing(true);
    setUndoFailed(null);
    try {
      const answer = await actions.undo(id);
      setUndoAnswer(answer.success ? null : answer);
      if (answer.success) setSavedNote(t("The change was undone.", "انلغى التغيير."));
    } catch {
      setUndoFailed(maybeSaved);
    } finally {
      setUndoing(false);
    }
  };

  const toolKey = side.mode === "cell" && side.cell.kind === "feature" ? side.cell.key : undefined;

  return (
    <div className="space-y-5 pb-24">
      <PageHead
        title={t("Plans and prices", "الباقات والأسعار")}
        note={t(
          "What each plan costs and holds. The landing page's prices are typed by hand: change them there too.",
          "شكد تكلف كل باقة وشنو بيها. أسعار صفحة الهبوط مكتوبة بالإيد: غيّرها هناك هم.",
        )}
      >
        <ToneChip tone="violet" icon={Lock}>
          {t("Only Ali", "بس علي")}
        </ToneChip>
        <QuietButton onClick={() => setSide(side.mode === "history" ? { mode: "idle" } : { mode: "history" })} aria-pressed={side.mode === "history"}>
          <History className="h-4 w-4" />
          {t("History of changes", "سجل التغييرات")}
        </QuietButton>
        {langSwitch}
      </PageHead>

      <HeroStrip label={t("Plans now", "الباقات هسه")}>
        <HeroCell
          wide
          label={t("Right now", "هسه")}
          value={
            changes.length > 0
              ? t(`${changeCount(changes.length, t)} not saved`, `${changeCount(changes.length, t)} ما انحفظ بعد`)
              : t(`${shopCount(shopsOnPlans, t)} on 3 plans`, `${shopCount(shopsOnPlans, t)} على 3 باقات`)
          }
          note={
            <span className="name-dir">{savedNote ??
            (feeWaiting > 0
              ? t(`On an older fee until the next renewal: ${shopCount(feeWaiting, t)}.`, `على الرسم القديم لحد التجديد الجاي: ${shopCount(feeWaiting, t)}.`)
              : t("Every shop pays today's prices.", "كل المتاجر تدفع أسعار اليوم."))}</span>
          }
          noteTone={savedNote ? "good" : "plain"}
        />
        {plans.map((plan) => (
          <HeroCell
            key={plan.plan}
            label={planWord(plan.plan, lang)}
            value={formatCount(plan.base_price_iqd)}
            valueTitle={formatIQD(plan.base_price_iqd)}
            note={<span className="name-dir">{t(`IQD/mo · ${shopCount(plan.shops, t)}`, `IQD بالشهر · ${shopCount(plan.shops, t)}`)}</span>}
          />
        ))}
        <HeroCell
          label={t("Trying a tool", "دتجرب أداة")}
          value={formatCount(trying)}
          note={<span className="name-dir">{trying > 0 ? t(trying === 1 ? "shop now" : "shops now", "كل متجر لحد تاريخه") : t("No shop now", "ولا متجر هسه")}</span>}
        />
      </HeroStrip>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <PlansMatrix
          board={board}
          pending={pending}
          selected={side.mode === "cell" ? side.cell : null}
          onSelect={(cell) => {
            setSavedNote(null);
            setSide({ mode: "cell", cell });
          }}
        />

        <div className="space-y-5 lg:sticky lg:top-4">
          {side.mode === "cell" ? (
            <CellEditor
              key={JSON.stringify(side.cell)}
              board={board}
              cell={side.cell}
              pending={pending}
              dryRun={actions.dryRun}
              nowMs={nowMs}
              onPut={put}
              onDrop={(key) => {
                drop(key);
                setSide({ mode: "idle" });
              }}
              onClose={() => setSide({ mode: "idle" })}
            />
          ) : side.mode === "review" ? (
            <ReviewCard
              changes={changes}
              dryRun={actions.dryRun}
              nowMs={nowMs}
              saving={saving}
              refusal={refusal}
              onSave={(reason) => void save(reason)}
              onDrop={(key) => {
                drop(key);
                if (pending.size <= 1) setSide({ mode: "idle" });
              }}
              onClose={() => setSide({ mode: "idle" })}
            />
          ) : side.mode === "history" ? (
            <HistoryCard
              board={board}
              nowMs={nowMs}
              undoing={undoing}
              undoCheck={undoAnswer}
              failed={undoFailed}
              onUndo={(id) => void askUndo(id)}
              onConfirmUndo={(id) => void confirmUndo(id)}
              onClose={() => setSide({ mode: "idle" })}
            />
          ) : (
            <Panel title={t("How a change goes out", "شلون يطلع التغيير")} aside={<SlidersHorizontal className="h-4 w-4 text-foreground/50" aria-hidden />}>
              <ol className="space-y-2 text-[13px] text-foreground/75">
                <li className="name-dir">{t("1. Click any cell: price, fee, limit or tool.", "1. اضغط على أي خانة: سعر، رسم، حد أو أداة.")}</li>
                <li className="name-dir">{t("2. The card says how many shops it touches.", "2. الكارت يكلك شكد متجر يلمس.")}</li>
                <li className="name-dir">{t("3. Changes wait at the bottom; save them together with a reason.", "3. التغييرات تنتظر جوه؛ احفظها سوا ويا السبب.")}</li>
                <li className="name-dir">{t("4. Prices reach each shop at its next renewal. Tools and limits change now.", "4. الأسعار توصل كل متجر بتجديده الجاي. الأدوات والحدود تتغير هسه.")}</li>
              </ol>
            </Panel>
          )}
          <ToolTries board={board} nowMs={nowMs} tools={actions.tries} initialKey={toolKey} />
        </div>
      </div>

      {changes.length > 0 && side.mode !== "review" && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 motion-safe:animate-in motion-safe:slide-in-from-bottom-4">
          <div className="flex w-full max-w-[720px] items-center gap-3 rounded-full bg-[#1E1E1E] py-2 pl-5 pr-2 text-white shadow-2xl shadow-black/30">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#EFFF00]" aria-hidden />
            <p
              className="name-dir min-w-0 flex-1 truncate text-[14px]"
              title={t("Nothing changes until you save", "ما يتغير شي لحد ما تحفظ")}
            >
              {t(`${changeCount(changes.length, t)} waiting`, `${changeCount(changes.length, t)} بالانتظار`)}
              <span className="text-white/60"> · {t("nothing changes until you save", "ما يتغير شي لحد ما تحفظ")}</span>
            </p>
            <button type="button" onClick={() => setPending(new Map())} className="rounded-full px-3 py-2 text-[13px] font-semibold text-white/70 hover:text-white">
              {t("Clear", "امسح")}
            </button>
            <InkButton onClick={() => setSide({ mode: "review" })} className="bg-[#EFFF00] text-[#1E1E1E] hover:bg-[#f4ff4d] dark:bg-[#EFFF00]">
              {t("Review", "راجع")}
            </InkButton>
          </div>
        </div>
      )}
    </div>
  );
}
