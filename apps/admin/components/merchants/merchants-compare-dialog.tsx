"use client";

import { useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@scheniders/ui/dialog";
import {
  Wallet,
  TrendingUp,
  ShoppingBag,
  Activity,
  MapPin,
  Calendar,
  X,
  ArrowUpRight,
  Trophy,
  Minus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUS_LABELS, type AdminTenant } from "@/types/admin";
import { daysAr, formatCount } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { planText, shopsAr, STATUS_LABELS_AR } from "./virtualized-merchant-table";

interface MerchantsCompareDialogProps {
  open: boolean;
  merchants: AdminTenant[];
  onClose: () => void;
  onOpenDetail?: (id: string) => void;
}

const STATUS_GRADIENTS: Record<string, string> = {
  active: "from-emerald-400 to-teal-500 shadow-emerald-500/30",
  trial: "from-amber-400 to-orange-500 shadow-amber-500/30",
  suspended: "from-rose-500 to-red-600 shadow-rose-500/40",
  cancelled: "from-slate-400 to-slate-500 shadow-slate-500/20",
};

const PLAN_GRADIENTS: Record<string, string> = {
  starter: "from-sky-400 to-cyan-500 shadow-sky-500/30",
  internal: "from-slate-400 to-slate-500 shadow-slate-500/30",
};

function daysSince(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  return Math.floor(
    (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24)
  );
}

/** "3d ago", or in Arabic "قبل 3 أيام". */
function daysAgoText(d: number, lang: ConsoleLang): string {
  return lang === "ar" ? `قبل ${daysAr(d)}` : `${d}d ago`;
}

function lastActiveText(dateStr: string | null | undefined, lang: ConsoleLang): string {
  if (!dateStr) return "—";
  const d = daysSince(dateStr);
  if (d === null) return "—";
  if (d === 0) return lang === "ar" ? "اليوم" : "Today";
  if (d < 30) return daysAgoText(d, lang);
  return lang === "ar" ? "قبل أكثر من 30 يوم" : "30d+ ago";
}

interface MetricRow {
  key: string;
  label: string;
  icon: typeof Wallet;
  values: number[];
  format: (n: number) => string;
  bestIs: "high" | "low" | "none";
  suffix?: string;
}

export function MerchantsCompareDialog({
  open,
  merchants,
  onClose,
  onOpenDetail,
}: MerchantsCompareDialogProps) {
  const lang = useConsoleLang();
  const t = useT();
  const rows: MetricRow[] = useMemo(() => {
    return [
      {
        key: "balance",
        label: t("Balance", "الرصيد"),
        icon: Wallet,
        values: merchants.map((m) => m.wallet?.balance_iqd ?? 0),
        format: formatCount,
        suffix: "IQD",
        bestIs: "high",
      },
      {
        // What each shop paid us (monthly fee, delivered orders, messages), not a monthly run rate.
        key: "revenue",
        label: t("Our fees, 30 days", "رسومنا، 30 يوم"),
        icon: TrendingUp,
        values: merchants.map((m) => m.fees_30d),
        format: formatCount,
        suffix: "IQD",
        bestIs: "high",
      },
      {
        // Real orders over the same 30 days, as the list counts them.
        key: "orders",
        label: t("Orders, 30 days", "الطلبات، 30 يوم"),
        icon: ShoppingBag,
        values: merchants.map((m) => m.orders_30d ?? 0),
        format: (n) => new Intl.NumberFormat("en-IQ").format(n),
        bestIs: "high",
      },
    ];
  }, [merchants, t]);

  if (merchants.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="md:max-w-5xl"
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">{t("Compare merchants", "قارن التجار")}</DialogTitle>

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shadow-md shadow-violet-500/30 ring-1 ring-white/20">
              <Activity className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-black text-foreground/70">
                {t("Compare", "قارن")}
              </p>
              <h2 className={cn("text-lg font-black tracking-tight text-foreground", lang === "ar" && "tracking-normal")}>
                {lang === "ar"
                  ? `${shopsAr(merchants.length)} جنب بعض`
                  : `${merchants.length} merchants side by side`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
            aria-label={t("Close compare", "سدّ المقارنة")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Merchant header tiles */}
        <div
          className="grid gap-3 mb-5"
          style={{
            gridTemplateColumns: `120px repeat(${merchants.length}, minmax(0, 1fr))`,
          }}
        >
          <div />
          {merchants.map((m) => {
            const logoBg = m.branding?.primary_color || "#1E1E1E";
            const planGrad = PLAN_GRADIENTS[m.plan] ?? "from-slate-400 to-slate-500";
            const statusGrad = STATUS_GRADIENTS[m.status] ?? "from-slate-400 to-slate-500";
            return (
              <div
                key={m.id}
                className="rounded-2xl border border-foreground/[0.06] bg-foreground/[0.02] p-3 relative"
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-base shrink-0 ring-1 ring-black/5"
                    style={{ backgroundColor: logoBg }}
                  >
                    {m.business_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-foreground truncate name-dir leading-tight" title={m.business_name}>
                      {m.business_name}
                    </p>
                    <p className="text-xs text-foreground/70 truncate font-medium" title={m.slug}>
                      {m.slug}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-2.5 flex-wrap">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-xs font-black text-white ring-1 ring-white/20 shadow-sm bg-gradient-to-br",
                      statusGrad
                    )}
                  >
                    {lang === "ar" ? STATUS_LABELS_AR[m.status] : STATUS_LABELS[m.status]}
                  </span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-xs font-black text-white ring-1 ring-white/20 shadow-sm bg-gradient-to-br",
                      planGrad
                    )}
                  >
                    {planText(m.plan, lang)}
                  </span>
                </div>
                {onOpenDetail && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDetail(m.id);
                      onClose();
                    }}
                    className="absolute top-2 right-2 p-1 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
                    title={t("Open details", "افتح التفاصيل")}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Metric rows */}
        <div className="space-y-1.5">
          {rows.map((row) => {
            const Icon = row.icon;
            const max = Math.max(...row.values, 0);
            const min = Math.min(...row.values);
            return (
              <div
                key={row.key}
                className="grid gap-3 items-center py-2 border-t border-foreground/[0.04]"
                style={{
                  gridTemplateColumns: `120px repeat(${merchants.length}, minmax(0, 1fr))`,
                }}
              >
                <div className="flex items-center gap-2 text-xs font-black text-foreground/70">
                  <Icon className="w-3.5 h-3.5 text-foreground/40" />
                  {row.label}
                </div>
                {row.values.map((v, i) => {
                  const isBest =
                    row.bestIs === "high"
                      ? v === max && max > 0
                      : row.bestIs === "low"
                        ? v === min && merchants.length > 1
                        : false;
                  const isWorst =
                    row.bestIs === "high"
                      ? v === min && merchants.length > 1 && max !== min
                      : row.bestIs === "low"
                        ? v === max && merchants.length > 1 && max !== min
                        : false;
                  return (
                    <div
                      key={i}
                      className={cn(
                        "rounded-xl px-3 py-2 flex items-center gap-1.5 relative",
                        isBest &&
                          "bg-emerald-50 dark:bg-emerald-400/10 ring-1 ring-emerald-200 dark:ring-emerald-400/30",
                        isWorst &&
                          "bg-rose-50 dark:bg-rose-400/10 ring-1 ring-rose-200 dark:ring-rose-400/30",
                        !isBest && !isWorst && "bg-foreground/[0.02]"
                      )}
                    >
                      {isBest && (
                        <Trophy className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      {isWorst && (
                        <Minus className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className="text-sm font-black text-foreground tabular-nums">
                        {row.format(v)}
                      </span>
                      {row.suffix && (
                        <span className="text-xs font-bold text-foreground/70">
                          {row.suffix}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Non-numeric rows */}
          <CompareInfoRow
            label={t("City", "المدينة")}
            icon={MapPin}
            merchants={merchants}
            getter={(m) => m.city ?? "—"}
          />
          <CompareInfoRow
            label={t("Last Active", "آخر نشاط")}
            icon={Activity}
            merchants={merchants}
            getter={(m) => lastActiveText(m.last_active_at, lang)}
          />
          <CompareInfoRow
            label={t("Joined", "انضم")}
            icon={Calendar}
            merchants={merchants}
            getter={(m) => {
              const d = daysSince(m.created_at);
              return d === null ? "—" : daysAgoText(d, lang);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CompareInfoRow({
  label,
  icon: Icon,
  merchants,
  getter,
}: {
  label: string;
  icon: typeof Wallet;
  merchants: AdminTenant[];
  getter: (m: AdminTenant) => string;
}) {
  return (
    <div
      className="grid gap-3 items-center py-2 border-t border-foreground/[0.04]"
      style={{
        gridTemplateColumns: `120px repeat(${merchants.length}, minmax(0, 1fr))`,
      }}
    >
      <div className="flex items-center gap-2 text-xs font-black text-foreground/70">
        <Icon className="w-3.5 h-3.5 text-foreground/40" />
        {label}
      </div>
      {merchants.map((m) => (
        <div
          key={m.id}
          className="rounded-xl px-3 py-2 bg-foreground/[0.02] text-sm font-bold text-foreground truncate"
         title={getter(m)}>
          {getter(m)}
        </div>
      ))}
    </div>
  );
}
