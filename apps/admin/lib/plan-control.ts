/*
 * «Plans and prices» (build plan package 6, idea 17 and 28): what the page
 * reads, the changes it can make, and the words for both. The database owns
 * every rule (20261216060100_plan_control): ranges, who may save, what a
 * change touches, prices from each shop's next renewal. This file only reads
 * its answers and names things.
 */

import { z } from "zod";
import { PLAN_FEATURES, type PlanFeature } from "@scheniders/shared/plan-features";
import { planName } from "@scheniders/shared/plans";
import type { ConsoleLang, Translate } from "./console-lang";

export const EDITABLE_PLANS = ["starter", "growth", "professional"] as const;
export type EditablePlan = (typeof EDITABLE_PLANS)[number];
const planSchema = z.enum(EDITABLE_PLANS);
/** Any plan a shop can be on, as the database names them. */
const anyPlanSchema = z.string();

export const LIMIT_FIELDS = [
  "base_price_iqd",
  "order_price_iqd",
  "max_team_members",
  "max_products",
  "monthly_screenshot_reads",
  "monthly_prime_statements",
] as const;
export type LimitField = (typeof LIMIT_FIELDS)[number];

/** Price fields reach a shop at its next renewal; the rest at once. */
export const PRICE_FIELDS: ReadonlySet<LimitField> = new Set(["base_price_iqd", "order_price_iqd"]);

const planRowSchema = z.object({
  plan: planSchema,
  base_price_iqd: z.number(),
  order_price_iqd: z.number().nullable(),
  max_team_members: z.number(),
  max_products: z.number(),
  monthly_screenshot_reads: z.number().nullable(),
  monthly_prime_statements: z.number().nullable(),
  recommended: z.boolean().nullable().optional(),
  shops: z.number(),
  paying: z.number(),
  trial: z.number(),
  tools_for: z.number(),
  fee_until_renewal: z.number(),
});
export type PlanRow = z.infer<typeof planRowSchema>;

const overrideSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string().nullable(),
  plan: anyPlanSchema,
  on: z.boolean(),
  starts_at: z.string(),
  ends_at: z.string(),
  note: z.string().nullable(),
  created_at: z.string(),
});
export type ToolTry = z.infer<typeof overrideSchema>;

const featureSchema = z.object({
  key: z.string(),
  min_plan: planSchema,
  overrides: z.array(overrideSchema),
});
export type FeatureRow = z.infer<typeof featureSchema>;

const effectSchema = z.object({
  kind: z.enum(["limit", "feature"]),
  plan: planSchema.optional(),
  field: z.string().optional(),
  key: z.string().optional(),
  old: z.unknown(),
  new: z.unknown(),
  from: z.enum(["now", "next_renewal"]),
  shops: z.number().optional(),
  paying: z.number().optional(),
  first_renewal: z.string().nullable().optional(),
  over: z.number().optional(),
  gain: z.number().optional(),
  lose: z.number().optional(),
});
export type ChangeEffect = z.infer<typeof effectSchema>;

const historySchema = z.object({
  id: z.number(),
  actor_name: z.string().nullable(),
  reason: z.string(),
  changes: z.array(effectSchema),
  undo_of: z.number().nullable(),
  undone_by: z.number().nullable(),
  created_at: z.string(),
});
export type HistoryRow = z.infer<typeof historySchema>;

const boardShopSchema = z.object({
  tenant_id: z.string(),
  plan: anyPlanSchema,
  effective_plan: anyPlanSchema.nullable(),
  status: z.string(),
});

export const planBoardSchema = z.object({
  version: z.number(),
  read_at: z.string(),
  plans: z.array(planRowSchema),
  features: z.array(featureSchema),
  history: z.array(historySchema),
  shops: z.array(boardShopSchema),
});
export type PlanBoard = z.infer<typeof planBoardSchema>;

/** One cell Ali changed on the page, before it is saved. */
export type PendingChange =
  | { kind: "limit"; plan: EditablePlan; field: LimitField; value: number | null }
  | { kind: "feature"; key: string; min_plan: EditablePlan };

export function cellKey(change: PendingChange): string {
  return change.kind === "limit" ? `limit:${change.plan}:${change.field}` : `feature:${change.key}`;
}

/** The answer to a dry run or a save. */
export const applyAnswerSchema = z.union([
  z.object({
    success: z.literal(true),
    applied: z.boolean(),
    version: z.number(),
    id: z.number().optional(),
    changes: z.array(effectSchema),
  }),
  z.object({ success: z.literal(false), error: z.string(), cell: z.string().optional(), version: z.number().optional() }),
]);
export type ApplyAnswer = z.infer<typeof applyAnswerSchema>;

export const tryAnswerSchema = z.union([
  z.object({ success: z.literal(true), id: z.string() }),
  z.object({ success: z.literal(false), error: z.string() }),
]);

export const shopSearchAnswerSchema = z.object({
  shops: z.array(z.object({ tenant_id: z.string(), display_id: z.number().nullable(), name: z.string().nullable(), plan: z.string() })),
});

// ── Words ───────────────────────────────────────────────────────────────

/** The plan's name as the merchant app writes it (@scheniders/shared/plans). */
export function planWord(plan: string, lang: ConsoleLang): string {
  return planName(plan, lang);
}

export function fieldName(field: string, t: Translate): string {
  switch (field) {
    case "base_price_iqd":
      return t("Price a month", "السعر بالشهر");
    case "order_price_iqd":
      return t("Fee per delivered order", "رسم كل طلب واصل");
    case "max_team_members":
      return t("People", "الأشخاص");
    case "max_products":
      return t("Products", "المنتجات");
    case "monthly_screenshot_reads":
      return t("Chat photo reads a month", "قراءة صور المحادثات بالشهر");
    case "monthly_prime_statements":
      return t("Prime statements a month", "كشوفات برايم بالشهر");
    default:
      return field;
  }
}

/** -1 or null mean no limit. */
export function limitWords(field: LimitField, value: number | null, t: Translate): string {
  if (value === null || value < 0) return t("No limit", "بلا حد");
  if (PRICE_FIELDS.has(field)) return `${new Intl.NumberFormat("en-US").format(value)} IQD`;
  return new Intl.NumberFormat("en-US").format(value);
}

/** Groups the tools in the order a merchant meets them. */
export const TOOL_GROUPS: ReadonlyArray<{ id: string; en: string; ar: string; keys: readonly PlanFeature[] }> = [
  {
    id: "orders",
    en: "Orders",
    ar: "الطلبات",
    keys: ["orders.filters", "orders.bulk", "orders.pro", "orders.screenshots", "whatsapp.auto", "whatsapp.broadcast", "shield.report", "bots.staff"],
  },
  {
    id: "store",
    en: "Store",
    ar: "المتجر",
    keys: [
      "store.sections", "store.looks", "store.pages", "store.discounts", "store.design", "store.languages",
      "store.growth", "store.domain", "store.versions", "store.css", "products.unlimited", "products.pro", "stock.pro",
    ],
  },
  {
    id: "sell",
    en: "Selling more",
    ar: "بيع أكثر",
    keys: ["offers", "carts.recovery", "loyalty.referrals", "price.tests", "ads.meta", "ads.pro", "customers.insights"],
  },
  {
    id: "money",
    en: "Money and numbers",
    ar: "الفلوس والأرقام",
    keys: ["analytics.history", "analytics.pro", "reports.full", "finance.profit", "finance.full", "expenses.pro", "prime.reports", "prime.statements"],
  },
  {
    id: "team",
    en: "Team",
    ar: "الفريق",
    keys: ["team.roles", "team.activity", "team.chat", "team.performance", "permissions.custom", "payroll", "vault.cloud", "claude.mcp"],
  },
];

const TOOL_NAMES: Record<PlanFeature, [en: string, ar: string]> = {
  "whatsapp.auto": ["Automatic WhatsApp", "واتساب التلقائي"],
  "whatsapp.broadcast": ["WhatsApp to many orders", "واتساب لطلبات هواية سوا"],
  "shield.report": ["Shield report", "تقرير الدرع"],
  "carts.recovery": ["Cart recovery", "استرجاع السلات"],
  offers: ["After-order offers", "العروض بعد الطلب"],
  "ads.meta": ["Ad profit from Meta", "ربح الإعلانات من ميتا"],
  "products.unlimited": ["Products without a limit", "منتجات بلا حد"],
  "products.pro": ["Advanced product tools", "أدوات المنتجات المتقدمة"],
  "orders.filters": ["Order filters and views", "فلاتر وعروض الطلبات"],
  "orders.bulk": ["Bulk actions", "الإجراءات الجماعية"],
  "orders.pro": ["More order tools", "أدوات طلبات أكثر"],
  "customers.insights": ["Customer insights", "تحليل الزباين"],
  "store.growth": ["Store growth tools", "أدوات نمو المتجر"],
  "store.domain": ["Your own domain", "دومين باسمك"],
  "store.languages": ["Store languages", "لغات المتجر"],
  "store.design": ["Store designs", "تصاميم المتجر"],
  "store.sections": ["Every store section", "كل أقسام المتجر"],
  "store.looks": ["Every ready look", "كل الأشكال الجاهزة"],
  "store.pages": ["More custom pages", "صفحات أكثر"],
  "store.discounts": ["More discount codes at once", "أكثر من كود خصم"],
  "orders.screenshots": ["Chat photo reads", "قراءة صور المحادثات"],
  "prime.statements": ["Statement PDF imports", "استيراد كشوفات PDF"],
  "analytics.history": ["Older numbers", "الأرقام القديمة"],
  "reports.full": ["Full reports", "التقارير كاملة"],
  "finance.profit": ["Net profit", "صافي الربح"],
  "expenses.pro": ["Advanced expenses", "المصاريف المتقدمة"],
  "team.roles": ["Team roles", "أدوار الفريق"],
  "team.activity": ["Team activity", "نشاط الفريق"],
  "team.chat": ["Team chat", "محادثة الفريق"],
  payroll: ["Salaries", "الرواتب"],
  "prime.reports": ["Prime statements", "كشوفات برايم"],
  "bots.staff": ["Staff bots", "بوتات الموظفين"],
  "vault.cloud": ["Nightly backup", "النسخة الاحتياطية كل ليلة"],
  "claude.mcp": ["Claude runs your store", "Claude يدير متجرك"],
  "store.versions": ["Store versions", "نسخ المتجر"],
  "price.tests": ["Price tests", "تجربة الأسعار"],
  "loyalty.referrals": ["Loyalty and referrals", "الولاء والإحالات"],
  "finance.full": ["Full finances", "المالية كاملة"],
  "team.performance": ["Team performance", "أداء الفريق"],
  "stock.pro": ["Pro stock", "المخزون الاحترافي"],
  "permissions.custom": ["Permissions per person", "صلاحيات لكل شخص"],
  "store.css": ["Custom code design", "تصميم بالكود"],
  "ads.pro": ["Advanced ads", "الإعلانات المتقدمة"],
  "analytics.pro": ["Advanced analytics", "التحليلات المتقدمة"],
};

export function isPlanFeature(key: string): key is PlanFeature {
  return Object.hasOwn(PLAN_FEATURES, key);
}

/** A tool's name as the merchant app shows it; a key the code does not know yet shows as itself. */
export function toolName(key: string, t: Translate): string {
  if (!isPlanFeature(key)) return key;
  const [en, ar] = TOOL_NAMES[key];
  return t(en, ar);
}

/** The database's refusal, in words. */
export function refusalWords(error: string, t: Translate): string {
  switch (error) {
    case "not_super_admin":
      return t("Only a super admin can change plans.", "بس السوبر أدمن يكدر يغير الباقات.");
    case "stale":
      return t("Someone saved a change while you worked. The page has the new numbers: check them and save again.",
        "واحد حفظ تغيير وانت تشتغل. الصفحة بيها الأرقام الجديدة، شوفها واحفظ مرة ثانية.");
    case "reason_required":
      return t("Write why, in a few words. It is kept in the log.", "اكتب السبب بكم كلمة. ينحفظ بالسجل.");
    case "value_out_of_range":
      return t("That number is outside what a plan can hold. Prices go in steps of 250, fees in steps of 5.",
        "هالرقم برا الحدود. الأسعار تمشي 250 بـ 250، والرسوم 5 بـ 5.");
    case "same_cell_twice":
      return t("The same cell is in the list twice.", "نفس الخانة مكررة.");
    case "too_many_changes":
      return t("Save at most 60 changes at once.", "احفظ 60 تغيير بالمرة كحد أعلى.");
    case "no_changes":
      return t("Nothing changed.", "ماكو تغيير.");
    case "not_newest":
      return t("Only the newest change can be undone.", "بس آخر تغيير ينلغي.");
    case "already_undone":
      return t("That change is already undone.", "هالتغيير منلغي من قبل.");
    case "days_1_to_30":
      return t("A try lasts 1 to 30 days.", "التجربة من يوم لـ 30 يوم.");
    case "demo_store":
      return t("The demo store has every tool already.", "متجر العرض بي كل الأدوات أصلاً.");
    case "shop_not_found":
      return t("That shop was not found.", "ما لكينا هالمتجر.");
    case "not_open":
      return t("That try has already ended.", "هالتجربة خلصت من قبل.");
    default:
      return t("It was not saved. Try again.", "ما انحفظ. جرب مرة ثانية.");
  }
}
