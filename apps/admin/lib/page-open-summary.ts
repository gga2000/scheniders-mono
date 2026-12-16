import { z } from "zod";

/** GET /api/page-opens: opens per page and person over the window, each page's first counted day. */
export const pageOpensAnswerSchema = z.object({
  days: z.number().int(),
  opens: z.array(
    z.object({
      page: z.string(),
      admin_user_id: z.string(),
      opens: z.number(),
      first_day: z.string(),
      name: z.string().nullable(),
    }),
  ),
});
export type PageOpensAnswer = z.infer<typeof pageOpensAnswerSchema>;

/** The page-open rule (build plan premortem): fewer opens than this in two weeks, and the page is fixed or folded into another. */
export const FEW_OPENS = 5;
/** The rule's window, in days. */
export const RULE_DAYS = 14;

export interface PageOpenLine {
  page: string;
  label: string;
  opens: number;
  /** Who opened it most, first. */
  people: string[];
}

export interface PageOpenSummary {
  /** Most opened first. */
  pages: PageOpenLine[];
  /** Menu pages under FEW_OPENS, once counting has run for the whole window; empty before. */
  few: PageOpenLine[];
  /** The first day anything was counted, or null before the first open. */
  countingSince: string | null;
  /** Whether counting has run for the rule's whole window. */
  ruleReady: boolean;
}

/** Days from one yyyy-mm-dd to another. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Pages by opens over the window, and the menu pages that broke the rule.
 * A menu page nobody opened has no row at all, so the menu is the list of
 * pages to judge; pages off the menu (a shop's page) are counted, not judged.
 */
export function summarisePageOpens(
  answer: PageOpensAnswer,
  menu: ReadonlyArray<{ href: string; label: string }>,
  today: string,
  labelOf: (page: string) => string | null,
): PageOpenSummary {
  const byPage = new Map<string, { opens: number; people: Map<string, number> }>();
  let countingSince: string | null = null;
  for (const row of answer.opens) {
    const entry = byPage.get(row.page) ?? { opens: 0, people: new Map<string, number>() };
    entry.opens += row.opens;
    const who = row.name ?? "Someone";
    entry.people.set(who, (entry.people.get(who) ?? 0) + row.opens);
    byPage.set(row.page, entry);
    if (countingSince === null || row.first_day < countingSince) countingSince = row.first_day;
  }

  const line = (page: string, label: string): PageOpenLine => {
    const entry = byPage.get(page);
    return {
      page,
      label,
      opens: entry?.opens ?? 0,
      people: entry ? [...entry.people.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name) : [],
    };
  };

  const pages = [...byPage.keys()]
    .map((page) => line(page, labelOf(page) ?? page))
    .sort((a, b) => b.opens - a.opens || a.label.localeCompare(b.label));

  const ruleReady = countingSince !== null && daysBetween(countingSince, today) >= RULE_DAYS - 1;
  const few = ruleReady
    ? menu
        .map((m) => line(m.href, m.label))
        .filter((l) => l.opens < FEW_OPENS)
        .sort((a, b) => a.opens - b.opens || a.label.localeCompare(b.label))
    : [];

  return { pages, few, countingSince, ruleReady };
}
