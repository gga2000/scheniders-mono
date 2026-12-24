import { z } from "zod";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDay, formatIQD } from "@/lib/format";
import { LIMIT_FIELDS, PRICE_FIELDS, fieldName, limitWords, toolName } from "@/lib/plan-control";
import { STAFF_TEXTS } from "@/lib/staff-texts";
import { EXIT_REASON_LABEL, exitReasonSchema } from "@/lib/trial-numbers";
import { TRIAL_REMINDER_INFO, TRIAL_REMINDERS } from "@/lib/trial-reminders";
import { planLabel, statusLabel } from "@/types/admin";

/**
 * What a staff step changed, before and after, read only from what the step's
 * own log row holds (admin_activity_logs.details). A step that logs only the
 * new value shows just that; one that logs neither shows nothing here and
 * keeps its plain words (lib/staff-actions).
 */
export interface StepValue {
  /** What changed, when the step's own words do not say it: "Trial ends". */
  label: string | null;
  /** Missing when the row does not hold the old value. */
  before?: string;
  after: string;
}

export interface StepChange {
  values: StepValue[];
  /** The details keys these say, so the row's summary does not say them again. */
  said: readonly string[];
}

const NOTHING: StepChange = { values: [], said: [] };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const onOff = (value: unknown): string | null => (typeof value === "boolean" ? (value ? "On" : "Off") : null);
const instantDay = (value: unknown): string | null => {
  const at = text(value);
  return at && !Number.isNaN(Date.parse(at)) ? formatDay(at) : null;
};

/** One value with what it was, or nothing when the row has no new value. */
function one(label: string | null, before: string | null, after: string | null, said: readonly string[]): StepChange {
  if (after === null) return NOTHING;
  return { values: [{ label, ...(before === null ? {} : { before }), after }], said };
}

/** A change the step's words already name in full unless the old value is known too. */
function pair(label: string | null, before: string | null, after: string | null, said: readonly string[]): StepChange {
  return before === null ? NOTHING : one(label, before, after, said);
}

/** The wallet before and after. A row that keeps the amount and the balance after it holds the balance before too. */
function wallet(d: Record<string, unknown>, moved: number | null, said: readonly string[]): StepChange {
  const after = number(d.new_balance_iqd) ?? number(d.new_balance);
  if (after === null) return NOTHING;
  const before = number(d.previous_balance_iqd) ?? number(d.previous_balance) ?? (moved === null ? null : after - moved);
  return one("Wallet", before === null ? null : formatCount(before), formatIQD(after), said);
}

const planEffect = z.object({
  kind: z.enum(["limit", "feature"]),
  plan: z.string().optional(),
  field: z.string().optional(),
  key: z.string().optional(),
  old: z.unknown(),
  new: z.unknown(),
});
const english = (en: string) => en;

/** One cell of Plans and prices: "Team, Price a month: 25,000 to 29,000 IQD". */
function planEffectValue(effect: z.infer<typeof planEffect>): StepValue[] {
  if (effect.kind === "feature") {
    const after = text(effect.new);
    if (!effect.key || !after) return [];
    const before = text(effect.old);
    return [{ label: toolName(effect.key, english), ...(before ? { before: planLabel(before) } : {}), after: planLabel(after) }];
  }
  const field = LIMIT_FIELDS.find((f) => f === effect.field);
  if (!field || !effect.plan) return [];
  // null is a real value here: no limit.
  const words = (value: unknown) => (value === null || typeof value === "number" ? limitWords(field, value, english) : null);
  const after = words(effect.new);
  if (after === null) return [];
  const before = words(effect.old);
  const unitless = before !== null && PRICE_FIELDS.has(field) ? before.replace(/ IQD$/, "") : before;
  return [{ label: `${planLabel(effect.plan)}, ${fieldName(field, english).toLowerCase()}`, ...(unitless === null ? {} : { before: unitless }), after }];
}

export function stepChange(action: string, details: Record<string, unknown> | null): StepChange {
  const d = details ?? {};
  switch (action) {
    case "status_change": {
      const [before, after] = [text(d.previous_status), text(d.status)];
      return pair(null, before && statusLabel(before), after && statusLabel(after), ["status", "previous_status"]);
    }
    case "plan_change":
    case "change_plan": {
      const after = text(d.plan) ?? text(d.to);
      // The shop and its subscription can disagree: then the subscription's plan is the one that moved.
      const shopPlan = text(d.previous_plan) ?? text(d.from);
      const before = shopPlan === after ? (text(d.previous_subscription_plan) ?? shopPlan) : shopPlan;
      return pair(null, before && planLabel(before), after && planLabel(after), ["plan", "to", "from", "previous_plan", "previous_subscription_plan"]);
    }
    case "extend_trial":
      return one("Trial ends", instantDay(d.previous_trial_ends_at), instantDay(d.new_trial_ends_at), ["previous_trial_ends_at", "new_trial_ends_at"]);
    case "extend_subscription":
    case "convert_trial":
      return one("Month ends", instantDay(d.previous_period_end), instantDay(d.current_period_end), ["previous_period_end", "current_period_end"]);
    case "force_unlock":
      return one("Open until", null, instantDay(d.period_end), ["period_end"]);
    case "add_lock_orders": {
      const [before, after] = [number(d.orders_left_before), number(d.orders_left)];
      return one("Orders left", before === null ? null : formatCount(before), after === null ? null : formatCount(after), ["orders_left_before", "orders_left"]);
    }
    case "top_up_wallet":
    case "top_up":
      return wallet(d, number(d.amount_iqd) ?? number(d.amount), ["new_balance_iqd", "new_balance", "previous_balance_iqd", "previous_balance"]);
    case "take_back_topup": {
      const amount = number(d.amount_iqd);
      // The step's words say the amount.
      return wallet(d, amount === null ? null : -amount, ["new_balance_iqd", "amount_iqd"]);
    }
    case "owner_phone_changed":
    case "owner_email_changed": {
      // `from` is written every time; empty means the owner had none.
      const before = "from" in d ? (text(d.from) ?? "None") : null;
      return one(null, before, text(d.to), ["from", "to"]);
    }
    case "set_transfer_number":
      return pair("Transfer number", text(d.from), text(d.transfer_no) ?? "None", ["from", "transfer_no"]);
    case "unpause_tenant": {
      const after = text(d.status);
      return one("Now", null, after && statusLabel(after), ["status"]);
    }
    case "update_tags": {
      if (!Array.isArray(d.tags)) return NOTHING;
      const tags = d.tags.filter((tag): tag is string => typeof tag === "string");
      return one("Now", null, tags.length > 0 ? tags.join(", ") : "No tags", ["tags"]);
    }
    case "shop_exit_reason": {
      const words = (value: unknown) => {
        const reason = exitReasonSchema.safeParse(value);
        return reason.success ? EXIT_REASON_LABEL[reason.data].en : text(value);
      };
      return one(null, words(d.previous_reason), words(d.reason), ["reason", "previous_reason"]);
    }
    case "trial_reminder_switch": {
      const key = TRIAL_REMINDERS.find((k) => k === d.key);
      return one(key ? TRIAL_REMINDER_INFO[key].title.en : text(d.key), onOff(d.was_on), onOff(d.on), ["key", "on", "was_on"]);
    }
    case "staff_text_change": {
      if (!("new" in d)) return NOTHING;
      const usual = "The usual text";
      const title = STAFF_TEXTS.find((t) => t.key === d.key)?.title.en ?? text(d.key);
      return one(title, "old" in d ? (text(d.old) ?? usual) : null, text(d.new) ?? usual, ["key", "old", "new"]);
    }
    case "reassign_lead":
      // The row keeps staff ids; the server adds the names (app/api/activity).
      return one(null, "from_name" in d ? (text(d.from_name) ?? "No owner") : null, "to_name" in d ? (text(d.to_name) ?? "No owner") : null, ["from_name", "to_name"]);
    case "paying_goal_set": {
      const [target, by] = [number(d.target), text(d.by)];
      if (target === null || by === null || Number.isNaN(Date.parse(by))) return NOTHING;
      return one("Goal", null, `${formatCount(target)} by ${formatDay(`${dayOf(by)}T12:00:00+03:00`)}`, ["target", "by"]);
    }
    case "setup_delivery_prices": {
      const values = ([["Baghdad", d.baghdad_iqd], ["Other cities", d.others_iqd]] as const).flatMap(([label, price]) => {
        const iqd = number(price);
        return iqd === null ? [] : [{ label, after: formatIQD(iqd) }];
      });
      return { values, said: ["baghdad_iqd", "others_iqd"] };
    }
    case "plan_change_saved": {
      const effects = z.array(planEffect).safeParse(d.changes);
      return effects.success ? { values: effects.data.flatMap(planEffectValue), said: ["changes"] } : NOTHING;
    }
    default:
      return NOTHING;
  }
}
