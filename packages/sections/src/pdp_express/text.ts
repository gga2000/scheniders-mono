import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { PhoneIssue } from "./phone";
import { EXPRESS_STRINGS, type ExpressStringKey } from "./strings";

/** Resolve an express chrome string and fill its `{token}` slots. */
export function xs(
  key: ExpressStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  let out = resolveI18n(EXPRESS_STRINGS[key], locale);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{${k}}`).join(String(v));
    }
  }
  return out;
}

const ISSUE_KEY = {
  short: "phoneShort",
  long: "phoneLong",
  prefix: "phonePrefix",
  operator: "phoneOperator",
} as const satisfies Record<PhoneIssue, ExpressStringKey>;

/** Why these digits cannot be an Iraqi mobile, in words. */
export function phoneIssueLine(issue: PhoneIssue, digits: string, locale: LocaleCode): string {
  return xs(ISSUE_KEY[issue], locale, { count: digits.length });
}

/** Words that only begin a first name: «عبد» alone is not how anybody is called. */
const BEGINS_A_NAME = /^(عبد|عبيد|أبو|ابو|أم|ام|abd|abdul|abdel|abu|umm?|om)$/i;

/** The first name in a typed name — the greeting never uses more than that. */
export function firstName(full: string): string {
  const [first = "", second] = full.trim().split(/\s+/);
  return second && BEGINS_A_NAME.test(first) ? `${first} ${second}` : first;
}

export { readsRtl } from "../helpers/reading";
