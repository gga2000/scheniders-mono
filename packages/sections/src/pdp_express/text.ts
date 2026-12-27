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

/** First word of a typed name — the greeting never uses more than that. */
export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? "";
}

export { readsRtl } from "../helpers/reading";
