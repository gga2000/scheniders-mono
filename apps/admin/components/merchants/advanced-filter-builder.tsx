"use client";

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, X, Filter, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { finishedFilters } from "@/lib/advanced-filters";
import { EASE_CHROME } from "@/lib/animation-constants";
import {
  PLAN_FILTER_OPTIONS,
  STATUS_LABELS,
  type FilterCondition,
  type FilterGroup,
  type AdvancedFilters,
} from "@/types/admin";
import { useT } from "@/lib/console-lang";

/** Every status, in the card's words ("Paused" was missing and the keys were shown raw). */
const STATUS_LABELS_AR: Readonly<Record<keyof typeof STATUS_LABELS, string>> = {
  trial: "تجربة",
  active: "فعّال",
  limited: "متوقف مؤقتاً",
  suspended: "موقوف",
  cancelled: "طلع",
};
const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[]).map((value) => ({
  value,
  label: STATUS_LABELS[value],
  labelAr: STATUS_LABELS_AR[value],
}));

// ── Field definitions ──────────────────────────────────────────────────
const FIELDS = [
  { id: "status", label: "Status", labelAr: "الحالة", type: "enum", options: STATUS_OPTIONS },
  // Plan names read the same in both languages.
  {
    id: "plan",
    label: "Plan",
    labelAr: "الباقة",
    type: "enum",
    options: PLAN_FILTER_OPTIONS.map((o) => ({ ...o, labelAr: o.label })),
  },
  { id: "city", label: "City", labelAr: "المدينة", type: "string" },
  { id: "balance", label: "Balance (IQD)", labelAr: "الرصيد (IQD)", type: "number" },
  { id: "orders", label: "Orders", labelAr: "الطلبات", type: "number" },
  { id: "health", label: "Health score", labelAr: "درجة الصحة", type: "number" },
  { id: "revenue", label: "Revenue/mo", labelAr: "الإيراد/شهر", type: "number" },
  { id: "last_active_at", label: "Last active", labelAr: "آخر نشاط", type: "date" },
  { id: "created_at", label: "Created date", labelAr: "تاريخ الانضمام", type: "date" },
  { id: "tags", label: "Tags", labelAr: "الوسوم", type: "array" },
] as const;

const OPERATORS: Record<string, Array<{ id: FilterCondition["operator"]; label: string; labelAr: string }>> = {
  enum: [
    { id: "equals", label: "is", labelAr: "هو" },
    { id: "not_equals", label: "is not", labelAr: "مو" },
    { id: "in", label: "is any of", labelAr: "أي وحدة من" },
  ],
  string: [
    { id: "equals", label: "equals", labelAr: "يساوي" },
    { id: "not_equals", label: "not equals", labelAr: "ما يساوي" },
    { id: "contains", label: "contains", labelAr: "بيه" },
  ],
  number: [
    { id: "equals", label: "=", labelAr: "=" },
    { id: "gt", label: ">", labelAr: ">" },
    { id: "gte", label: ">=", labelAr: ">=" },
    { id: "lt", label: "<", labelAr: "<" },
    { id: "lte", label: "<=", labelAr: "<=" },
    { id: "between", label: "between", labelAr: "بين" },
  ],
  date: [
    { id: "before", label: "before", labelAr: "قبل" },
    { id: "after", label: "after", labelAr: "بعد" },
    { id: "between", label: "between", labelAr: "بين" },
    { id: "within_last", label: "within last (days)", labelAr: "خلال آخر (أيام)" },
  ],
  array: [
    { id: "contains", label: "contains", labelAr: "بيه" },
    { id: "not_contains", label: "does not contain", labelAr: "ما بيه" },
  ],
};

// ── Props ──────────────────────────────────────────────────────────────
interface AdvancedFilterBuilderProps {
  /** What is on the list now: the window opens on it. */
  applied: AdvancedFilters | null;
  onClose: () => void;
  /** The finished lines, or null when none is: the list then has no advanced filter. */
  onApply: (filters: AdvancedFilters | null) => void;
}

// ── Helpers ────────────────────────────────────────────────────────────
function createCondition(): FilterCondition {
  return { field: "status", operator: "equals", value: "" };
}

function createGroup(): FilterGroup {
  return { logic: "and", conditions: [createCondition()] };
}

export function AdvancedFilterBuilder({ applied, onClose, onApply }: AdvancedFilterBuilderProps) {
  const t = useT();
  const [filters, setFilters] = useState<AdvancedFilters>(
    () => applied ?? { logic: "and", groups: [createGroup()] },
  );

  const updateGroupLogic = useCallback((groupIdx: number, logic: "and" | "or") => {
    setFilters((prev) => ({
      ...prev,
      groups: prev.groups.map((g, i) => (i === groupIdx ? { ...g, logic } : g)),
    }));
  }, []);

  const updateCondition = useCallback(
    (groupIdx: number, condIdx: number, updates: Partial<FilterCondition>) => {
      setFilters((prev) => ({
        ...prev,
        groups: prev.groups.map((g, gi) =>
          gi === groupIdx
            ? {
                ...g,
                conditions: g.conditions.map((c, ci) =>
                  ci === condIdx ? { ...c, ...updates } : c
                ),
              }
            : g
        ),
      }));
    },
    []
  );

  const addCondition = useCallback((groupIdx: number) => {
    setFilters((prev) => ({
      ...prev,
      groups: prev.groups.map((g, i) =>
        i === groupIdx ? { ...g, conditions: [...g.conditions, createCondition()] } : g
      ),
    }));
  }, []);

  const removeCondition = useCallback((groupIdx: number, condIdx: number) => {
    setFilters((prev) => ({
      ...prev,
      groups: prev.groups.map((g, gi) =>
        gi === groupIdx
          ? { ...g, conditions: g.conditions.filter((_, ci) => ci !== condIdx) }
          : g
      ).filter((g) => g.conditions.length > 0),
    }));
  }, []);

  const addGroup = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      groups: [...prev.groups, createGroup()],
    }));
  }, []);

  const removeGroup = useCallback((groupIdx: number) => {
    setFilters((prev) => ({
      ...prev,
      groups: prev.groups.filter((_, i) => i !== groupIdx),
    }));
  }, []);

  const handleApply = () => {
    onApply(finishedFilters(filters));
    onClose();
  };

  const handleClear = () => {
    setFilters({ logic: "and", groups: [createGroup()] });
  };

  return (
    <AnimatePresence>
      <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 !m-0 bg-black/20 backdrop-blur-sm z-[200]"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ duration: 0.2, ease: EASE_CHROME as unknown as number[] }}
            className="fixed top-[10%] left-1/2 -translate-x-1/2 w-full max-w-2xl bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-2xl z-[201] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--card-border)]">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-foreground/50" />
                <h2 className="text-sm font-bold text-foreground">{t("Advanced filters", "فلاتر متقدمة")}</h2>
              </div>
              <button onClick={onClose} className="p-1 rounded-lg hover:bg-foreground/5 transition-colors">
                <X className="w-4 h-4 text-foreground/50" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4">
              {/* Top-level logic */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-foreground/70">{t("Match", "طابق")}</span>
                <LogicToggle value={filters.logic} onChange={(l) => setFilters((f) => ({ ...f, logic: l }))} />
                <span className="text-foreground/70">{t("of the following groups", "من هاي المجموعات")}</span>
              </div>

              {/* Groups */}
              {filters.groups.map((group, groupIdx) => (
                <div
                  key={groupIdx}
                  className="border border-[var(--card-border)] rounded-xl p-4 space-y-3"
                >
                  {/* Group header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-foreground/70">{t("Where", "إذا")}</span>
                      <LogicToggle
                        value={group.logic}
                        onChange={(l) => updateGroupLogic(groupIdx, l)}
                      />
                      <span className="text-foreground/70">{t("conditions match", "الشروط تنطبق")}</span>
                    </div>
                    {filters.groups.length > 1 && (
                      <button
                        onClick={() => removeGroup(groupIdx)}
                        className="p-1 text-foreground/70 hover:text-red-500 transition-colors"
                        aria-label={t("Remove group", "شيل المجموعة")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Conditions */}
                  {group.conditions.map((condition, condIdx) => (
                    <ConditionRow
                      key={condIdx}
                      condition={condition}
                      onChange={(updates) => updateCondition(groupIdx, condIdx, updates)}
                      onRemove={() => removeCondition(groupIdx, condIdx)}
                      canRemove={group.conditions.length > 1}
                    />
                  ))}

                  {/* Add condition */}
                  <button
                    onClick={() => addCondition(groupIdx)}
                    className="text-xs text-foreground/70 hover:text-foreground/70 transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    {t("Add condition", "ضيف شرط")}
                  </button>
                </div>
              ))}

              {/* Add group */}
              <button
                onClick={addGroup}
                className="text-xs text-foreground/70 hover:text-foreground/70 transition-colors flex items-center gap-1 px-1"
              >
                <Plus className="w-3 h-3" />
                {t("Add group", "ضيف مجموعة")}
              </button>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-4 border-t border-[var(--card-border)]">
              <button
                onClick={handleClear}
                className="text-xs text-foreground/70 hover:text-foreground transition-colors"
              >
                {t("Clear all", "شيل الكل")}
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-[var(--card-border)] hover:border-foreground/30 transition-all"
                >
                  {t("Cancel", "إلغاء")}
                </button>
                <button
                  onClick={handleApply}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 transition-all"
                >
                  {t("Apply filters", "طبّق الفلاتر")}
                </button>
              </div>
            </div>
          </motion.div>
      </>
    </AnimatePresence>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────

function LogicToggle({ value, onChange }: { value: "and" | "or"; onChange: (v: "and" | "or") => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-0.5 bg-foreground/[0.05] rounded-lg p-0.5">
      {(["and", "or"] as const).map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={cn(
            "px-2 py-0.5 text-xs font-bold rounded-md transition-all",
            value === opt
              ? "bg-[var(--card-bg)] text-foreground shadow-sm"
              : "text-foreground/70 hover:text-foreground/60"
          )}
        >
          {opt === "and" ? t("and", "و") : t("or", "أو")}
        </button>
      ))}
    </div>
  );
}

function ConditionRow({
  condition,
  onChange,
  onRemove,
  canRemove,
}: {
  condition: FilterCondition;
  onChange: (updates: Partial<FilterCondition>) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const t = useT();
  const field = FIELDS.find((f) => f.id === condition.field);
  const fieldType = field?.type ?? "string";
  const operators = OPERATORS[fieldType] ?? OPERATORS.string;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Field select */}
      <select
        value={condition.field}
        onChange={(e) => {
          // The new field's own first choice: a date has no "equals", and the row said "before" while it asked "equals".
          const next = FIELDS.find((f) => f.id === e.target.value);
          if (next) onChange({ field: next.id, value: "", secondValue: undefined, operator: OPERATORS[next.type][0].id });
        }}
        className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground min-w-[120px]"
      >
        {FIELDS.map((f) => (
          <option key={f.id} value={f.id}>{t(f.label, f.labelAr)}</option>
        ))}
      </select>

      {/* Operator select */}
      <select
        value={condition.operator}
        onChange={(e) => {
          const next = operators.find((op) => op.id === e.target.value);
          if (!next) return;
          // "is any of" holds a list, the others one value: a change between them keeps what was picked.
          const picked = Array.isArray(condition.value) ? condition.value : condition.value ? [condition.value] : [];
          const value = next.id === "in" ? picked : Array.isArray(condition.value) ? (picked[0] ?? "") : condition.value;
          onChange({ operator: next.id, value, secondValue: undefined });
        }}
        className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground"
      >
        {operators.map((op) => (
          <option key={op.id} value={op.id}>{t(op.label, op.labelAr)}</option>
        ))}
      </select>

      {/* Value input */}
      {field?.type === "enum" && condition.operator === "in" ? (
        <div className="flex items-center gap-1 flex-wrap">
          {field.options.map((opt) => {
            const picked = Array.isArray(condition.value) ? condition.value : [];
            const on = picked.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ value: on ? picked.filter((v) => v !== opt.value) : [...picked, opt.value] })}
                className={cn(
                  "px-2.5 py-1.5 text-xs rounded-lg border transition-colors",
                  on
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground",
                )}
              >
                {t(opt.label, opt.labelAr)}
              </button>
            );
          })}
        </div>
      ) : field?.type === "enum" ? (
        <select
          value={String(condition.value)}
          onChange={(e) => onChange({ value: e.target.value })}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground min-w-[120px]"
        >
          <option value="">{t("Select...", "اختار...")}</option>
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.label, opt.labelAr)}</option>
          ))}
        </select>
      ) : condition.operator === "between" ? (
        <div className="flex items-center gap-1">
          <input
            type={fieldType === "date" ? "date" : "number"}
            value={String(condition.value ?? "")}
            onChange={(e) => onChange({ value: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground w-24"
            placeholder={t("From", "من")}
          />
          <span className="text-xs text-foreground/70">{t("to", "إلى")}</span>
          <input
            type={fieldType === "date" ? "date" : "number"}
            value={String(condition.secondValue ?? "")}
            onChange={(e) => onChange({ secondValue: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground w-24"
            placeholder={t("To", "إلى")}
          />
        </div>
      ) : (
        <input
          type={fieldType === "number" ? "number" : fieldType === "date" ? "date" : "text"}
          value={String(condition.value ?? "")}
          onChange={(e) => onChange({ value: e.target.value })}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground min-w-[120px]"
          placeholder={
            condition.operator === "within_last" ? t("Number of days", "عدد الأيام") : t("Value...", "القيمة...")
          }
        />
      )}

      {/* Remove */}
      {canRemove && (
        <button
          onClick={onRemove}
          className="p-1 text-foreground/70 hover:text-red-500 transition-colors"
          aria-label={t("Remove condition", "شيل الشرط")}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
