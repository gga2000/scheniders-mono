"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  Settings,
  Plus,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { EASE_CHROME } from "@/lib/animation-constants";
import { trialClock } from "@/lib/baghdad-day";
import { effectiveStatus } from "@/lib/effective-status";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import type { AdminTenant } from "@/types/admin";
import { useConsoleLang, useT } from "@/lib/console-lang";

// ── Rule Types ────────────────────────────────────────────────────────

type RuleField = "balance" | "orders" | "last_active_days" | "trial_remaining_days";
type RuleOperator = "lt" | "lte" | "gt" | "gte" | "eq";

interface AlertRule {
  id: string;
  field: RuleField;
  operator: RuleOperator;
  value: number;
  enabled: boolean;
}

interface TriggeredAlert {
  ruleId: string;
  merchantId: string;
  merchantName: string;
  message: string;
}

const FIELD_OPTIONS: { value: RuleField; label: string; labelAr: string; unit: string; unitAr: string }[] = [
  { value: "balance", label: "Wallet balance", labelAr: "رصيد المحفظة", unit: "IQD", unitAr: "IQD" },
  { value: "orders", label: "Orders in the last 30 days", labelAr: "الطلبات بآخر 30 يوم", unit: "orders", unitAr: "طلب" },
  { value: "last_active_days", label: "Days since last active", labelAr: "أيام من آخر نشاط", unit: "days", unitAr: "يوم" },
  { value: "trial_remaining_days", label: "Trial days remaining", labelAr: "أيام التجربة الباقية", unit: "days", unitAr: "يوم" },
];

const OPERATOR_OPTIONS: { value: RuleOperator; label: string; labelAr: string; symbol: string }[] = [
  { value: "lt", label: "less than", labelAr: "أقل من", symbol: "<" },
  { value: "lte", label: "at most", labelAr: "بالأكثر", symbol: "\u2264" },
  { value: "gt", label: "greater than", labelAr: "أكثر من", symbol: ">" },
  { value: "gte", label: "at least", labelAr: "على الأقل", symbol: "\u2265" },
  { value: "eq", label: "equal to", labelAr: "يساوي", symbol: "=" },
];

const STORAGE_KEY = "admin-smart-alert-rules";

function loadRules(): AlertRule[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveRules(rules: AlertRule[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Quota exceeded or unavailable
  }
}

function getMerchantFieldValue(merchant: AdminTenant, field: RuleField): number | null {
  switch (field) {
    case "balance":
      return merchant.wallet?.balance_iqd ?? 0;
    case "orders":
      return merchant.orders_30d ?? 0;
    case "last_active_days": {
      if (!merchant.last_active_at) return null;
      const diff = Date.now() - new Date(merchant.last_active_at).getTime();
      return Math.floor(diff / (1000 * 60 * 60 * 24));
    }
    case "trial_remaining_days": {
      // A paused trial's days still run (lib/effective-status).
      if (effectiveStatus(merchant.status, merchant.restrictions) !== "trial" || !merchant.trial_ends_at) return null;
      return trialClock(merchant.trial_ends_at).days;
    }
    default:
      return null;
  }
}

function checkCondition(actual: number, operator: RuleOperator, target: number): boolean {
  switch (operator) {
    case "lt": return actual < target;
    case "lte": return actual <= target;
    case "gt": return actual > target;
    case "gte": return actual >= target;
    case "eq": return actual === target;
  }
}

function makeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

// ── Preset templates ──────────────────────────────────────────────────

const PRESET_RULES: Omit<AlertRule, "id">[] = [
  { field: "balance", operator: "lt", value: 5000, enabled: true },
  { field: "orders", operator: "eq", value: 0, enabled: true },
  { field: "trial_remaining_days", operator: "lte", value: 3, enabled: true },
  { field: "last_active_days", operator: "gte", value: 7, enabled: true },
];

// ── Component ─────────────────────────────────────────────────────────

interface SmartAlertRulesProps {
  /** The shops of the list loaded so far: the rules are checked in the browser, against these. */
  merchants: AdminTenant[];
  /** How many shops the list has in all, so the panel can say when it checked only some. */
  total: number;
  /** A toolbar icon, for a toolbar group. */
  bare?: boolean;
}

export function SmartAlertRules({ merchants, total, bare = false }: SmartAlertRulesProps) {
  const t = useT();
  const lang = useConsoleLang();
  const [isOpen, setIsOpen] = useState(false);
  const [rules, setRules] = useState<AlertRule[]>(loadRules);

  // Persist rules on change
  useEffect(() => {
    saveRules(rules);
  }, [rules]);

  // Evaluate rules against merchants
  const alerts = useMemo<TriggeredAlert[]>(() => {
    const results: TriggeredAlert[] = [];
    for (const rule of rules) {
      if (!rule.enabled) continue;
      const fieldInfo = FIELD_OPTIONS.find((f) => f.value === rule.field);
      const opInfo = OPERATOR_OPTIONS.find((o) => o.value === rule.operator);
      if (!fieldInfo || !opInfo) continue;

      for (const m of merchants) {
        const val = getMerchantFieldValue(m, rule.field);
        if (val === null) continue;
        if (checkCondition(val, rule.operator, rule.value)) {
          results.push({
            ruleId: rule.id,
            merchantId: m.id,
            merchantName: m.business_name,
            message:
              lang === "ar"
                ? `${fieldInfo.labelAr}: ${formatCount(val)} ${fieldInfo.unitAr} (${opInfo.symbol} ${formatCount(rule.value)})`
                : `${fieldInfo.label} is ${formatCount(val)} ${fieldInfo.unit} (${opInfo.symbol} ${formatCount(rule.value)})`,
          });
        }
      }
    }
    return results;
  }, [rules, merchants, lang]);

  const addRule = useCallback(() => {
    setRules((prev) => [
      ...prev,
      { id: makeId(), field: "balance", operator: "lt", value: 5000, enabled: true },
    ]);
  }, []);

  const removeRule = useCallback((id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const updateRule = useCallback((id: string, updates: Partial<AlertRule>) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    );
  }, []);

  const addPresets = useCallback(() => {
    setRules((prev) => {
      const newRules = PRESET_RULES.map((p) => ({ ...p, id: makeId() }));
      return [...prev, ...newRules];
    });
  }, []);

  const alertCount = alerts.length;

  return (
    <>
      {/* Trigger button */}
      {bare ? (
        <ToolbarIconButton icon={Bell} label={t("Smart alert rules", "قواعد التنبيه الذكية")} badge={alertCount} onClick={() => setIsOpen(true)} />
      ) : (
      <button
        onClick={() => setIsOpen(true)}
        className="relative p-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/70 hover:text-foreground/70 transition-all"
        title={t("Smart alert rules", "قواعد التنبيه الذكية")}
        aria-label={t("Smart alert rules", "قواعد التنبيه الذكية")}
      >
        <Bell className="w-3.5 h-3.5" />
        {alertCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 leading-none rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center">
            {alertCount > 99 ? "99+" : alertCount}
          </span>
        )}
      </button>
      )}

      {/* Settings panel (modal) */}
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setIsOpen(false); }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2, ease: EASE_CHROME }}
              className="bg-[var(--card-bg)] rounded-2xl shadow-2xl border border-[var(--card-border)] w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--card-border)]">
                <div className="flex items-center gap-2">
                  <Settings className="w-4 h-4 text-foreground/50" />
                  <h2 className="text-sm font-bold text-foreground">{t("Smart Alert Rules", "قواعد التنبيه الذكية")}</h2>
                  {alertCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400">
                      {t(`${alertCount} triggered`, `${alertCount} اشتغل`)}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {merchants.length < total && (
                  <p className="text-[13px] text-foreground/70">
                    {t(
                      `Checked against the ${formatCount(merchants.length)} shops loaded so far, of ${formatCount(total)}. Scroll the list to check more.`,
                      `انفحصت على ${formatCount(merchants.length)} متجر اللي تحمّلت لهسه، من ${formatCount(total)}. انزل بالقائمة حتى تفحص بعد.`,
                    )}
                  </p>
                )}
                {rules.length === 0 ? (
                  <div className="text-center py-8">
                    <AlertTriangle className="w-8 h-8 text-foreground/20 mx-auto mb-3" />
                    <p className="text-sm text-foreground/70 mb-3">{t("No alert rules configured", "ماكو قواعد تنبيه")}</p>
                    <button
                      onClick={addPresets}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-foreground text-background hover:opacity-90 transition-all"
                    >
                      {t("Add Default Rules", "ضيف القواعد الأساسية")}
                    </button>
                  </div>
                ) : (
                  rules.map((rule) => {
                    const matchCount = alerts.filter((a) => a.ruleId === rule.id).length;
                    const field = FIELD_OPTIONS.find((f) => f.value === rule.field);
                    return (
                      <div
                        key={rule.id}
                        className={cn(
                          "p-3 rounded-xl border transition-all",
                          rule.enabled
                            ? "border-[var(--card-border)] bg-[var(--card-bg)]"
                            : "border-[var(--card-border)] bg-foreground/[0.02] opacity-60"
                        )}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                              className="w-3.5 h-3.5 rounded border-[var(--card-border)] accent-[#1E1E1E]"
                            />
                            <span className="text-xs font-semibold text-foreground/70">
                              {rule.enabled ? t("Active", "شغّالة") : t("Paused", "طافية")}
                            </span>
                          </label>
                          {matchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400">
                              {t(`${matchCount} match${matchCount !== 1 ? "es" : ""}`, `${matchCount} تطابق`)}
                            </span>
                          )}
                          <button
                            onClick={() => removeRule(rule.id)}
                            className="p-1 rounded text-foreground/70 hover:text-red-500 transition-colors"
                            aria-label={t("Remove rule", "شيل القاعدة")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-foreground/70">{t("When", "إذا")}</span>
                          <select
                            value={rule.field}
                            onChange={(e) => updateRule(rule.id, { field: e.target.value as RuleField })}
                            className="px-2 py-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/10"
                          >
                            {FIELD_OPTIONS.map((f) => (
                              <option key={f.value} value={f.value}>{t(f.label, f.labelAr)}</option>
                            ))}
                          </select>
                          <span className="text-xs text-foreground/70">{t("is", "كان")}</span>
                          <select
                            value={rule.operator}
                            onChange={(e) => updateRule(rule.id, { operator: e.target.value as RuleOperator })}
                            className="px-2 py-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-foreground/10"
                          >
                            {OPERATOR_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>{t(o.label, o.labelAr)}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            value={rule.value}
                            onChange={(e) => updateRule(rule.id, { value: Number(e.target.value) })}
                            className="w-20 px-2 py-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] text-xs text-foreground text-right focus:outline-none focus:ring-1 focus:ring-foreground/10"
                          />
                          <span className="text-xs text-foreground/70">
                            {field && t(field.unit, field.unitAr)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Triggered alerts preview */}
                {alerts.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[var(--card-border)]">
                    <h3 className="text-xs font-semibold text-foreground/70 mb-2">
                      {t(`Triggered Alerts (${alerts.length})`, `التنبيهات اللي اشتغلت (${alerts.length})`)}
                    </h3>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {alerts.slice(0, 20).map((alert, idx) => (
                        <div
                          key={`${alert.ruleId}-${alert.merchantId}-${idx}`}
                          className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-red-50/50 dark:bg-red-400/5"
                        >
                          <AlertTriangle className="w-3 h-3 text-red-500 shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-foreground name-dir truncate" title={alert.merchantName}>
                              {alert.merchantName}
                            </p>
                            <p className="text-xs text-foreground/70 truncate" title={alert.message}>
                              {alert.message}
                            </p>
                          </div>
                        </div>
                      ))}
                      {alerts.length > 20 && (
                        <p className="text-xs text-foreground/70 text-center">
                          {t(`+${alerts.length - 20} more alerts`, `+${alerts.length - 20} تنبيه بعد`)}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-[var(--card-border)] flex items-center justify-between">
                <button
                  onClick={addRule}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-foreground/70 hover:text-foreground border border-dashed border-[var(--card-border)] hover:border-foreground/30 transition-all flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("Add Rule", "ضيف قاعدة")}
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-foreground text-background hover:opacity-90 transition-all"
                >
                  {t("Done", "تمام")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
