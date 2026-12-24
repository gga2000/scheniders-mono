import { z } from "zod";
import { addDays, dayOf, lastDaysStart } from "@/lib/baghdad-day";
import { ON_TRIAL_FILTER } from "@/lib/effective-status";
import { ilikeContains } from "@/lib/search-filter";
import { shopGovernorate } from "@/lib/shop-city";
import type { AdvancedFilters, FilterCondition } from "@/types/admin";

/*
 * Merchants, Advanced filters: what the window builds, as one PostgREST
 * filter on tenants. The database filters every shop before the list is cut
 * into pages, so the count and the pages agree. Numbers that are not a column
 * of the shop are the staff_* functions over its row (migrations
 * staff_list_filters and merchants_advanced_filters).
 */

const NUMBER_COLUMN = new Map([
  ["balance", "staff_wallet_balance"],
  ["orders", "staff_orders_30d"],
  ["health", "staff_health_score"],
  ["revenue", "staff_fees_30d"],
]);
const DATE_COLUMN = new Map([
  ["created_at", "created_at"],
  ["last_active_at", "staff_last_active"],
]);
const NUMBER_OPERATOR = new Map([["equals", "eq"], ["gt", "gt"], ["gte", "gte"], ["lt", "lt"], ["lte", "lte"]]);

/** Dinars, orders and points are whole numbers, and none is past the database's integer. */
const number = z.string().trim().min(1).pipe(z.coerce.number<string>().int().min(-2_000_000_000).max(2_000_000_000));
const day = z.string().refine((d) => {
  const noon = Date.parse(`${d}T12:00:00+03:00`);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(noon) && dayOf(noon) === d;
});
const text = z.string().trim().min(1).max(100);
const lastDays = z.string().trim().regex(/^\d{1,4}$/).transform(Number).pipe(z.number().min(1).max(3650));
const plans = z.enum(["starter", "growth", "professional", "enterprise", "internal"]);
const statuses = z.enum(["trial", "active", "limited", "suspended", "cancelled"]);

/** A value in quotes: commas, brackets and dots in it are text, not filter syntax. */
const quoted = (value: string) => `"${value.replace(/[\\"]/g, "\\$&")}"`;
const startOf = (d: string) => quoted(`${d}T00:00:00+03:00`);

function choice(field: "status" | "plan", value: string): string | null {
  if (field === "plan") {
    const plan = plans.safeParse(value);
    return plan.success ? `plan.eq.${plan.data}` : null;
  }
  const status = statuses.safeParse(value);
  if (!status.success) return null;
  // A paused trial is on trial, as in the Status filter beside it.
  return status.data === "trial" ? `or(${ON_TRIAL_FILTER})` : `status.eq.${status.data}`;
}

/** The other way round. A shop with nothing there is not that value either. */
const isNot = (filter: string) => (/^(and|or)\(/.test(filter) ? `not.${filter}` : `not.and(${filter})`);

/** One line of the window as a filter, or null when it is unfinished or cannot be read. */
function conditionFilter({ field, operator, value, secondValue }: FilterCondition, now: number): string | null {
  if (field === "status" || field === "plan") {
    if (operator === "in") {
      const asked = z.array(z.string()).min(1).max(10).safeParse(value);
      const parts = asked.success ? asked.data.map((v) => choice(field, v)) : [];
      return parts.length > 0 && parts.every((p) => p !== null) ? `or(${parts.join(",")})` : null;
    }
    const one = choice(field, String(value ?? ""));
    if (!one || (operator !== "equals" && operator !== "not_equals")) return null;
    return operator === "equals" ? one : isNot(one);
  }

  const numberColumn = NUMBER_COLUMN.get(field);
  if (numberColumn) {
    const first = number.safeParse(value);
    if (!first.success) return null;
    if (operator === "between") {
      const second = number.safeParse(secondValue);
      if (!second.success) return null;
      const [low, high] = [Math.min(first.data, second.data), Math.max(first.data, second.data)];
      return `and(${numberColumn}.gte.${low},${numberColumn}.lte.${high})`;
    }
    const op = NUMBER_OPERATOR.get(operator);
    return op ? `${numberColumn}.${op}.${first.data}` : null;
  }

  const dateColumn = DATE_COLUMN.get(field);
  if (dateColumn) {
    if (operator === "within_last") {
      const days = lastDays.safeParse(value);
      return days.success ? `${dateColumn}.gte.${quoted(lastDaysStart(days.data, now))}` : null;
    }
    const first = day.safeParse(value);
    if (!first.success) return null;
    // Whole Baghdad days: before and after leave the day itself out, between keeps both.
    if (operator === "before") return `${dateColumn}.lt.${startOf(first.data)}`;
    if (operator === "after") return `${dateColumn}.gte.${startOf(addDays(first.data, 1))}`;
    if (operator !== "between") return null;
    const second = day.safeParse(secondValue);
    if (!second.success) return null;
    const [from, to] = [first.data, second.data].sort();
    return `and(${dateColumn}.gte.${startOf(from)},${dateColumn}.lt.${startOf(addDays(to, 1))})`;
  }

  const words = text.safeParse(value);
  if (!words.success) return null;
  if (field === "city") {
    if (operator === "contains") return `city.ilike.${ilikeContains(words.data)}`;
    // "بغداد" and "Baghdad" are one city; a place that is no governorate is matched as typed.
    const governorate = shopGovernorate(words.data);
    const pattern = governorate?.pattern ?? `^\\s*${words.data.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`;
    const same = `city.imatch.${quoted(pattern)}`;
    if (operator === "equals") return same;
    return operator === "not_equals" ? `or(city.is.null,not.and(${same}))` : null;
  }
  if (field === "tags") {
    const has = `staff_tags.cs.${quoted(`{${quoted(words.data)}}`)}`;
    if (operator === "contains") return has;
    return operator === "not_contains" ? isNot(has) : null;
  }
  return null;
}

/** The lines that are filled in; null when none is, so there is nothing to filter by. */
export function finishedFilters(filters: AdvancedFilters): AdvancedFilters | null {
  const groups = filters.groups
    .map((g) => ({ ...g, conditions: g.conditions.filter((c) => conditionFilter(c, 0) !== null) }))
    .filter((g) => g.conditions.length > 0);
  return groups.length > 0 ? { ...filters, groups } : null;
}

const logic = z.enum(["and", "or"]);
/** A finished set of lines, as a list request and a saved view carry it. */
export const AdvancedFiltersSchema = z.object({
  logic,
  groups: z
    .array(
      z.object({
        logic,
        conditions: z
          .array(
            z.object({
              field: z.string(),
              operator: z.enum([
                "equals", "not_equals", "gt", "gte", "lt", "lte", "between", "in",
                "not_in", "contains", "not_contains", "before", "after", "within_last",
              ]),
              value: z.union([z.string(), z.array(z.string())]),
              secondValue: z.string().optional(),
            }),
          )
          .min(1)
          .max(20),
      }),
    )
    .min(1)
    .max(10),
});

/**
 * The `advanced` value of a list request as the body of one PostgREST `or`
 * filter. One line that cannot be read refuses the whole request: dropping it
 * would show shops nobody asked for.
 */
export function readAdvancedFilters(raw: string | null, now: number = Date.now()): { or?: string } | { error: string } {
  if (!raw) return {};
  const refused = { error: "These filters could not be read" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return refused;
  }
  const asked = AdvancedFiltersSchema.safeParse(json);
  if (!asked.success) return refused;
  const groups: string[] = [];
  for (const group of asked.data.groups) {
    const parts = group.conditions.map((c) => conditionFilter(c, now));
    if (parts.some((p) => p === null)) return refused;
    groups.push(`${group.logic}(${parts.join(",")})`);
  }
  // `or` around one `and(...)` is that `and`: one kind of filter for both choices.
  return { or: `${asked.data.logic}(${groups.join(",")})` };
}
