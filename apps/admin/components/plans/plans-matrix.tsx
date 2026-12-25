"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, FlaskConical, Lock } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import {
  EDITABLE_PLANS,
  TOOL_GROUPS,
  cellKey,
  fieldName,
  limitWords,
  planWord,
  toolName,
  type EditablePlan,
  type FeatureRow,
  type LimitField,
  type PendingChange,
  type PlanBoard,
  type PlanRow,
} from "@/lib/plan-control";
import { cn } from "@/lib/utils";
import { shopCount } from "./counts";

/** Which cell the side card is working on. */
export type PlanCell = { kind: "limit"; plan: EditablePlan; field: LimitField } | { kind: "feature"; key: string };

export function sameCell(a: PlanCell | null, b: PlanCell): boolean {
  if (!a || a.kind !== b.kind) return false;
  return a.kind === "limit" && b.kind === "limit" ? a.plan === b.plan && a.field === b.field : a.kind === "feature" && b.kind === "feature" && a.key === b.key;
}

const RANK: Record<EditablePlan, number> = { starter: 1, growth: 2, professional: 3 };

/** Whether a tool is open on `plan`, with the change waiting to be saved counted in. */
export function toolOpen(minPlan: EditablePlan, plan: EditablePlan): boolean {
  return RANK[plan] >= RANK[minPlan];
}

const GRID = "grid grid-cols-[minmax(200px,1.3fr)_repeat(3,minmax(0,1fr))]";

const LIMIT_ROWS: ReadonlyArray<{ field: LimitField; section: "money" | "limits" }> = [
  { field: "base_price_iqd", section: "money" },
  { field: "order_price_iqd", section: "money" },
  { field: "max_team_members", section: "limits" },
  { field: "max_products", section: "limits" },
  { field: "monthly_screenshot_reads", section: "limits" },
  { field: "monthly_prime_statements", section: "limits" },
];

/**
 * The plans side by side (screen 7): price, fees, limits and every tool, one
 * column per plan. A click on a cell opens it in the side card; a cell with a
 * change waiting shows the new value over the old one, struck through.
 */
export function PlansMatrix({
  board,
  pending,
  selected,
  onSelect,
}: {
  board: PlanBoard;
  pending: ReadonlyMap<string, PendingChange>;
  selected: PlanCell | null;
  onSelect: (cell: PlanCell) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const plans = EDITABLE_PLANS.map((plan) => board.plans.find((p) => p.plan === plan)).filter((p): p is PlanRow => Boolean(p));
  const features = new Map(board.features.map((f) => [f.key, f]));
  const allOpen = openGroups.size === TOOL_GROUPS.length;

  const minPlanOf = (feature: FeatureRow): EditablePlan => {
    const change = pending.get(cellKey({ kind: "feature", key: feature.key, min_plan: feature.min_plan }));
    return change?.kind === "feature" ? change.min_plan : feature.min_plan;
  };

  const toggleGroup = (id: string) =>
    setOpenGroups((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-label={t("Plans side by side", "الباقات جنب بعض")} className="pastel-card overflow-hidden p-0">
      {/* Plan heads */}
      <div className={cn(GRID, "border-b border-[var(--card-border)]")}>
        <div className="px-5 py-4">
          <p className="name-dir text-[13px] text-foreground/70">{t("Click a cell to change it", "اضغط على أي خانة حتى تغيرها")}</p>
        </div>
        {plans.map((plan) => (
          <div key={plan.plan} className={cn("border-l border-[var(--card-border)] px-4 py-4", plan.plan === "growth" && "bg-[#EFFF00]/25")}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="name-dir text-[15px] font-semibold text-foreground">{planWord(plan.plan, lang)}</p>
              {plan.plan === "growth" && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[#1E1E1E] px-2 py-0.5 text-[13px] font-semibold text-[#EFFF00]">{t("We push", "ننصح بيها")}</span>
              )}
            </div>
            <p className="name-dir mt-1 text-[13px] text-foreground/70">
              {t(
                `${shopCount(plan.shops, t)} · ${formatCount(plan.paying)} pay · ${formatCount(plan.trial)} on trial`,
                `${shopCount(plan.shops, t)} · ${formatCount(plan.paying)} يدفعون · ${formatCount(plan.trial)} تجربة`,
              )}
            </p>
          </div>
        ))}
      </div>

      <SectionHead title={t("Price and fees", "السعر والرسوم")} />
      {LIMIT_ROWS.filter((r) => r.section === "money").map(({ field }) => (
        <LimitRow key={field} field={field} plans={plans} pending={pending} selected={selected} onSelect={onSelect} />
      ))}
      <div className={cn(GRID, "border-t border-[var(--card-border)]")}>
        <RowLabel title={t("Fee on a returned parcel", "رسم الطرد الراجع")} note={t("Returns are always free", "الراجع دائماً ببلاش")} />
        {plans.map((plan) => (
          <div key={plan.plan} className="flex items-center gap-1.5 border-l border-[var(--card-border)] px-4 py-3 text-[14px] text-foreground/70">
            <Lock className="h-3.5 w-3.5" aria-hidden />0
          </div>
        ))}
      </div>

      <SectionHead title={t("Limits", "الحدود")} />
      {LIMIT_ROWS.filter((r) => r.section === "limits").map(({ field }) => (
        <LimitRow key={field} field={field} plans={plans} pending={pending} selected={selected} onSelect={onSelect} />
      ))}

      <SectionHead
        title={t(`Tools in each plan · ${board.features.length} switches`, `الأدوات بكل باقة · ${board.features.length} مفتاح`)}
        aside={
          <button
            type="button"
            onClick={() => setOpenGroups(allOpen ? new Set() : new Set(TOOL_GROUPS.map((g) => g.id)))}
            className="text-[13px] font-semibold text-foreground/70 underline-offset-4 hover:text-foreground hover:underline"
          >
            {allOpen ? t("Show less", "قلل") : t("Show all", "اعرض الكل")}
          </button>
        }
      />
      {TOOL_GROUPS.map((group) => {
        const rows = group.keys.map((key) => features.get(key)).filter((f): f is FeatureRow => Boolean(f));
        const open = openGroups.has(group.id);
        return (
          <div key={group.id} className="border-t border-[var(--card-border)]">
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              aria-expanded={open}
              className={cn(GRID, "w-full text-left transition-colors hover:bg-foreground/[0.03]")}
            >
              <span className="flex items-center gap-2 px-5 py-3 text-[14px] font-semibold text-foreground">
                <ChevronDown className={cn("h-4 w-4 text-foreground/50 transition-transform motion-reduce:transition-none", !open && "-rotate-90")} aria-hidden />
                {lang === "ar" ? group.ar : group.en}
              </span>
              {plans.map((plan) => {
                const count = rows.filter((f) => toolOpen(minPlanOf(f), plan.plan)).length;
                return (
                  <span key={plan.plan} className="flex items-center gap-2 border-l border-[var(--card-border)] px-4 py-3">
                    <span className="flex flex-wrap gap-1" aria-hidden>
                      {rows.map((f) => (
                        <span key={f.key} className={cn("h-2 w-2 rounded-full", toolOpen(minPlanOf(f), plan.plan) ? "bg-[#1E1E1E] dark:bg-white" : "bg-foreground/15")} />
                      ))}
                    </span>
                    <span className="text-[13px] tabular-nums text-foreground/70">
                      {count}/{rows.length}
                    </span>
                  </span>
                );
              })}
            </button>
            {open &&
              rows.map((feature) => (
                <ToolRow
                  key={feature.key}
                  feature={feature}
                  minPlan={minPlanOf(feature)}
                  changed={minPlanOf(feature) !== feature.min_plan}
                  plans={plans}
                  selected={sameCell(selected, { kind: "feature", key: feature.key })}
                  onSelect={() => onSelect({ kind: "feature", key: feature.key })}
                />
              ))}
          </div>
        );
      })}
      <div className="h-2" />
    </section>
  );
}

function ToolRow({
  feature,
  minPlan,
  changed,
  plans: cols,
  selected: isSelected,
  onSelect: select,
}: {
  feature: FeatureRow;
  minPlan: EditablePlan;
  changed: boolean;
  plans: PlanRow[];
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useT();
  const trying = feature.overrides.length;
  return (
    <button
      type="button"
      onClick={select}
      aria-pressed={isSelected}
      className={cn(
        GRID,
        "w-full border-t border-dashed border-[var(--card-border)] text-left transition-colors hover:bg-foreground/[0.03]",
        isSelected && "bg-foreground/[0.04] ring-2 ring-inset ring-[#1E1E1E] dark:ring-white",
      )}
    >
      <span className="flex min-w-0 items-center gap-2 py-2.5 pl-11 pr-3 text-[14px] text-foreground/85">
        <span className="name-dir truncate" title={toolName(feature.key, t)}>{toolName(feature.key, t)}</span>
        {trying > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[13px] font-semibold text-violet-800 dark:bg-violet-400/15 dark:text-violet-300">
            <FlaskConical className="h-3 w-3" aria-hidden />
            {trying}
          </span>
        )}
      </span>
      {cols.map((plan) => {
        const on = toolOpen(minPlan, plan.plan);
        const was = toolOpen(feature.min_plan, plan.plan);
        return (
          <span key={plan.plan} className="flex items-center border-l border-[var(--card-border)] px-4 py-2.5">
            <span
              className={cn(
                "inline-flex h-5 w-5 items-center justify-center rounded-full border-2",
                on ? "border-[#1E1E1E] bg-[#1E1E1E] dark:border-white dark:bg-white" : "border-foreground/20",
                changed && on !== was && "ring-2 ring-indigo-500 ring-offset-2 ring-offset-[var(--card-bg)]",
              )}
              aria-label={on ? t("Open", "مفتوحة") : t("Locked", "مقفولة")}
            />
          </span>
        );
      })}
    </button>
  );
}

function LimitRow({
  field,
  plans: cols,
  pending: waiting,
  selected: picked,
  onSelect: select,
}: {
  field: LimitField;
  plans: PlanRow[];
  pending: ReadonlyMap<string, PendingChange>;
  selected: PlanCell | null;
  onSelect: (cell: PlanCell) => void;
}) {
  const t = useT();
  return (
    <div className={cn(GRID, "border-t border-[var(--card-border)]")}>
      <RowLabel title={fieldName(field, t)} note={field === "base_price_iqd" ? t("From each shop's next renewal", "من تجديد كل متجر الجاي") : undefined} />
      {cols.map((plan) => {
        const cell: PlanCell = { kind: "limit", plan: plan.plan, field };
        const change = waiting.get(cellKey({ kind: "limit", plan: plan.plan, field, value: null }));
        const now = plan[field];
        const isSelected = sameCell(picked, cell);
        return (
          <button
            key={plan.plan}
            type="button"
            onClick={() => select(cell)}
            aria-pressed={isSelected}
            className={cn(
              "flex min-w-0 flex-col items-start border-l border-[var(--card-border)] px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03]",
              isSelected && "bg-foreground/[0.04] ring-2 ring-inset ring-[#1E1E1E] dark:ring-white",
            )}
          >
            {change?.kind === "limit" ? (
              <>
                <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums text-[var(--ink-blue)]">{limitWords(field, change.value, t)}</span>
                <span className="text-[13px] tabular-nums text-foreground/70 line-through">{limitWords(field, now, t)}</span>
              </>
            ) : (
              <span className={cn("whitespace-nowrap tabular-nums text-foreground", field === "base_price_iqd" ? "text-[17px] font-semibold" : "text-[15px]")}>
                {limitWords(field, now, t)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SectionHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-t border-[var(--card-border)] bg-foreground/[0.03] px-5 py-2">
      <h3 className="text-[13px] font-semibold text-foreground/70">{title}</h3>
      {aside}
    </div>
  );
}

function RowLabel({ title, note }: { title: string; note?: string }) {
  return (
    <div className="px-5 py-3">
      <p className="name-dir text-[14px] text-foreground">{title}</p>
      {note && <p className="name-dir text-[13px] text-foreground/70">{note}</p>}
    </div>
  );
}
