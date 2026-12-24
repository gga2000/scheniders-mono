"use client";

import { useEffect, useState } from "react";
import { FlaskConical, Loader2, Plus, Search, X } from "lucide-react";
import { EmptyState, Panel } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { daysAr, formatUntilDay } from "@/lib/format";
import { TOOL_GROUPS, planWord, toolName, type PlanBoard } from "@/lib/plan-control";
import { cn } from "@/lib/utils";
import { InkButton, QuietButton } from "./plan-buttons";

export interface FoundShop {
  tenant_id: string;
  display_id: number | null;
  name: string | null;
  plan: string;
}

export interface TryTools {
  searchShops: (q: string) => Promise<FoundShop[]>;
  /** Resolves to null when it started, or the refusal in words. */
  start: (input: { tenant_id: string; key: string; days: number }) => Promise<string | null>;
  /** Fails when the database did not answer. */
  end: (id: string) => Promise<void> | void;
  ending: string | null;
}

const DAYS = [7, 14, 30] as const;

/**
 * «Try a new tool on a few shops first» (idea 28): which shops have a tool
 * their plan does not give them, until when, and the box to add one. The
 * tool is on for that shop only and falls away at its end date.
 */
export function ToolTries({ board, nowMs, tools, initialKey }: { board: PlanBoard; nowMs: number; tools: TryTools; initialKey?: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const tries = board.features.flatMap((f) => f.overrides.map((o) => ({ ...o, key: f.key })));
  const [key, setKey] = useState(initialKey ?? "price.tests");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FoundShop[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);
  /** The try whose X was pressed: it asks once before the shop loses the tool. */
  const [asking, setAsking] = useState<string | null>(null);
  const [endFailed, setEndFailed] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [shop, setShop] = useState<FoundShop | null>(null);
  const [days, setDays] = useState<number>(14);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // A tool opened in the table becomes the box's tool.
  const [shownKey, setShownKey] = useState(initialKey);
  if (initialKey !== shownKey) {
    setShownKey(initialKey);
    if (initialKey) setKey(initialKey);
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || shop) return;
    let live = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      tools
        .searchShops(q)
        .then((shops) => {
          if (!live) return;
          setFound(shops);
          setSearchFailed(false);
        })
        .catch(() => {
          if (!live) return;
          setFound([]);
          setSearchFailed(true);
        })
        .finally(() => live && setSearching(false));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query, shop, tools]);

  const maybeDone = t(
    "No answer came back, so it may have been done. Reload the page and look before trying again.",
    "ما رجع جواب، فممكن صارت. حدّث الصفحة وشوف قبل ما تجرّب مرة ثانية.",
  );

  const add = async () => {
    if (!shop) return;
    setBusy(true);
    setRefusal(null);
    try {
      const refused = await tools.start({ tenant_id: shop.tenant_id, key, days });
      if (refused) setRefusal(refused);
      else {
        setShop(null);
        setQuery("");
        setFound([]);
      }
    } catch {
      setRefusal(maybeDone);
    } finally {
      setBusy(false);
    }
  };

  const end = async (id: string) => {
    setEndFailed(null);
    try {
      await tools.end(id);
      setAsking(null);
    } catch {
      setEndFailed(id);
    }
  };

  return (
    <Panel
      title={t("Try a new tool on a few shops first", "جرب أداة على كم متجر أول")}
      aside={<FlaskConical className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden />}
    >
      <p className="name-dir mb-3 text-[13px] text-foreground/70">
        {t("On for that shop only, whatever its plan says, up to 30 days. Then the plan decides again.",
          "تشتغل لهالمتجر بس، شنو ما جانت خطته، لحد 30 يوم. بعدين الخطة ترجع تقرر.")}
      </p>

      {tries.length === 0 ? (
        <EmptyState icon={FlaskConical} title={t("No shop is trying a tool", "ولا متجر ديجرب أداة")} />
      ) : (
        <ul className="mb-4 space-y-2">
          {tries.map((row) => (
            <li key={row.id} className="rounded-2xl border border-[var(--card-border)] px-3 py-2">
              <div className="flex items-center gap-3">
                <span className="h-8 w-1.5 shrink-0 rounded-full bg-violet-300 dark:bg-violet-400/60" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 text-[14px]">
                    <span className="name-dir truncate font-semibold text-foreground" title={row.business_name ?? ""}>
                      {row.business_name ?? t("A shop", "متجر")}
                    </span>
                    {row.display_id !== null && <span className="shrink-0 tabular-nums text-foreground/70">#{row.display_id}</span>}
                  </div>
                  <p
                    className="name-dir truncate text-[13px] text-foreground/70"
                    title={`${toolName(row.key, t)} · ${planWord(row.plan, lang)} · ${t("ends", "تخلص")} ${formatUntilDay(row.ends_at, new Date(nowMs), lang)}`}
                  >
                    {toolName(row.key, t)} · {planWord(row.plan, lang)} · {t("ends", "تخلص")} {formatUntilDay(row.ends_at, new Date(nowMs), lang)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEndFailed(null);
                    setAsking(row.id);
                  }}
                  disabled={tools.ending === row.id}
                  aria-label={t("End it now", "خلصها هسه")}
                  title={t("End it now", "خلصها هسه")}
                  className="rounded-full p-1.5 text-foreground/70 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40"
                >
                  {tools.ending === row.id ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <X className="h-4 w-4" />}
                </button>
              </div>
              {asking === row.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--card-border)] pt-2">
                  <p className="min-w-0 flex-1 text-[13px] font-semibold text-foreground">
                    {t("End it for this shop?", "نخلصها لهذا المتجر؟")}
                  </p>
                  <QuietButton className="px-3 py-1.5" onClick={() => setAsking(null)}>
                    {t("Back", "رجوع")}
                  </QuietButton>
                  <InkButton className="px-3 py-1.5" disabled={tools.ending === row.id} onClick={() => void end(row.id)}>
                    {t("Yes, end", "إي، خلصها")}
                  </InkButton>
                  {endFailed === row.id && (
                    <p role="alert" className="w-full text-[13px] text-[var(--ink-red)]">
                      {maybeDone}
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 rounded-2xl bg-foreground/[0.04] p-3">
        <label className="block">
          <span className="text-[13px] font-semibold text-foreground">{t("Tool", "الأداة")}</span>
          <select
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--card-border)] bg-white px-3 text-[14px] dark:bg-white/5"
          >
            {TOOL_GROUPS.map((group) => (
              <optgroup key={group.id} label={lang === "ar" ? group.ar : group.en}>
                {group.keys.map((k) => (
                  <option key={k} value={k}>
                    {toolName(k, t)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <div>
          <span className="text-[13px] font-semibold text-foreground">{t("Also on for", "تشتغل كمان لـ")}</span>
          {shop ? (
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-white px-3 py-2 dark:bg-white/5">
              <span className="name-dir min-w-0 truncate text-[14px]" title={shop.name ?? ""}>
                {shop.name}
              </span>
              {shop.display_id !== null && <span className="mr-auto shrink-0 text-[13px] tabular-nums text-foreground/70">#{shop.display_id}</span>}
              <button type="button" onClick={() => setShop(null)} aria-label={t("Pick another shop", "اختار متجر ثاني")} className="text-foreground/70 hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Shop name or number", "اسم المتجر أو رقمه")}
                className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-white pl-9 pr-3 text-[14px] outline-none focus:ring-2 focus:ring-[#1E1E1E] dark:bg-white/5"
              />
              {query.trim().length >= 2 && (
                <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-1 shadow-lg">
                  {searching ? (
                    <li className="px-3 py-2 text-[13px] text-foreground/60">{t("Looking…", "ندور…")}</li>
                  ) : searchFailed ? (
                    <li className="px-3 py-2 text-[13px] text-[var(--ink-red)]">{t("Could not search. Try again.", "ما كدرنا ندور. جرّب مرة ثانية.")}</li>
                  ) : found.length === 0 ? (
                    <li className="px-3 py-2 text-[13px] text-foreground/60">{t("No open shop by that name.", "ماكو متجر مفتوح بهالاسم.")}</li>
                  ) : (
                    found.map((s) => (
                      <li key={s.tenant_id}>
                        <button type="button" onClick={() => setShop(s)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[14px] hover:bg-foreground/5">
                          <span className="flex min-w-0 items-baseline gap-1.5">
                            <span className="name-dir truncate" title={s.name ?? ""}>
                              {s.name}
                            </span>
                            {s.display_id !== null && <span className="shrink-0 text-[13px] tabular-nums text-foreground/70">#{s.display_id}</span>}
                          </span>
                          <span className="shrink-0 text-[13px] text-foreground/70">{planWord(s.plan, lang)}</span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>
          )}
        </div>

        <div role="radiogroup" aria-label={t("For how long", "لمدة شكد")} className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={days === d}
              onClick={() => setDays(d)}
              className={cn(
                "whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
                days === d ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "bg-white text-foreground/70 hover:bg-foreground/5 dark:bg-white/5",
              )}
            >
              {t(`${d} days`, daysAr(d))}
            </button>
          ))}
          <InkButton className="ml-auto whitespace-nowrap" disabled={!shop || busy} onClick={() => void add()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
            {t("Turn on", "شغلها")}
          </InkButton>
        </div>
        {refusal && <p className="name-dir text-[13px] text-[var(--ink-red)]">{refusal}</p>}
      </div>
    </Panel>
  );
}
