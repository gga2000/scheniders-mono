"use client";

import { useMemo, useState } from "react";
import { Bell, Check, Loader2, Search, Send, Smartphone, X } from "lucide-react";
import { Panel } from "@/components/shared/kit";
import { shopCount } from "@/components/plans/counts";
import { InkButton, QuietButton } from "@/components/plans/plan-buttons";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatDayTime, formatUntil } from "@/lib/format";
import {
  GROUP_KEYS,
  MESSAGE_MAX,
  groupName,
  groupShops,
  messageRefusalWords,
  type GroupKey,
  type GrowShop,
  type SendAnswer,
  type TestAnswer,
} from "@/lib/grow";
import { cn } from "@/lib/utils";
import { PhonePreview } from "./phone-preview";

export interface MessageTools {
  test: (input: { body: string; group_key: string; group_label: string; tenant_ids: string[] }) => Promise<TestAnswer>;
  send: (id: number) => Promise<SendAnswer>;
}

type Tested = Extract<TestAnswer, { success: true }> & { body: string; group: GroupKey; ids: string };
type Sent = Extract<SendAnswer, { success: true }>;

/**
 * The group message composer (build plan idea 15, screen 8). Pick who gets
 * it, write the words, see them on a phone, send to your own phone first,
 * then to the shops. Changing the words or the group after the test means a
 * new test. One message a day, never WhatsApp (the database holds both).
 */
export function MessageComposer({
  shops,
  nowMs,
  nextSendAt,
  tools,
  start,
}: {
  shops: readonly GrowShop[];
  nowMs: number;
  /** The first moment the next message may go (admin_grow_board.next_send_at). */
  nextSendAt: string;
  tools: MessageTools;
  /** The Previews page starts with words and a test done. */
  start?: { group?: GroupKey; body?: string; tested?: Tested };
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [group, setGroup] = useState<GroupKey>(start?.group ?? "trial");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [body, setBody] = useState(start?.body ?? "");
  const [tested, setTested] = useState<Tested | null>(start?.tested ?? null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState<"test" | "send" | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const counts = useMemo(
    () => new Map(GROUP_KEYS.map((key) => [key, groupShops(key, shops, nowMs, picked).length])),
    [shops, nowMs, picked],
  );
  const chosen = useMemo(() => groupShops(group, shops, nowMs, picked), [group, shops, nowMs, picked]);
  const reachable = chosen.filter((s) => s.has_owner).length;
  const ids = chosen.map((s) => s.tenant_id).sort().join(",");
  const words = body.trim();
  const testFits = tested !== null && tested.body === words && tested.group === group && tested.ids === ids;
  const waitMs = Date.parse(nextSendAt) - nowMs;
  const waiting = waitMs > 0;
  const whenWords = (iso: string) => formatDayTime(iso, new Date(nowMs), lang);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return shops
      .filter((s) => !picked.has(s.tenant_id) && (String(s.display_id).includes(q) || (s.name ?? "").toLowerCase().includes(q)))
      .slice(0, 6);
  }, [query, shops, picked]);

  function edit(next: () => void) {
    next();
    setSent(null);
    setRefusal(null);
  }

  async function runTest() {
    setBusy("test");
    setRefusal(null);
    try {
      const answer = await tools.test({
        body: words,
        group_key: group,
        group_label: groupName(group, t),
        tenant_ids: chosen.map((s) => s.tenant_id),
      });
      if (answer.success) setTested({ ...answer, body: words, group, ids });
      else setRefusal(messageRefusalWords(answer.error, answer.detail, t, whenWords));
    } catch (error) {
      setRefusal(error instanceof Error ? error.message : t("Could not send the test.", "ما طلعت التجربة."));
    } finally {
      setBusy(null);
    }
  }

  async function runSend() {
    if (!tested) return;
    setBusy("send");
    setRefusal(null);
    try {
      const answer = await tools.send(tested.id);
      if (answer.success) {
        setSent(answer);
        setTested(null);
        setBody("");
      } else setRefusal(messageRefusalWords(answer.error, answer.detail, t, whenWords));
    } catch (error) {
      setRefusal(error instanceof Error ? error.message : t("Could not send.", "ما طلعت."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel
      title={t("Message to shop owners", "رسالة لأصحاب المتاجر")}
      aside={
        <span className="inline-flex items-center gap-1.5 text-[13px] text-foreground/70">
          <Bell className="h-4 w-4" aria-hidden />
          {t("One a day", "وحدة باليوم")}
        </span>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-5">
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-foreground/70">{t("To", "إلى")}</legend>
            <div role="radiogroup" className="flex flex-wrap gap-2">
              {GROUP_KEYS.map((key) => {
                const on = key === group;
                const n = counts.get(key) ?? 0;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => edit(() => setGroup(key))}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors",
                      on
                        ? "border-[#1E1E1E] bg-[#1E1E1E] text-white dark:border-white dark:bg-white dark:text-[#1E1E1E]"
                        : "border-[var(--card-border)] bg-white text-foreground/75 hover:bg-foreground/5 dark:bg-white/5",
                    )}
                  >
                    <span className="name-dir">{groupName(key, t)}</span>
                    <span className={cn("tabular-nums", on ? "text-white/75 dark:text-[#1E1E1E]/75" : "text-foreground/70")}>{formatCount(n)}</span>
                  </button>
                );
              })}
            </div>

            {group === "picked" && (
              <div className="mt-3 rounded-2xl bg-foreground/[0.03] p-3">
                {picked.size > 0 && (
                  <ul className="mb-2 flex flex-wrap gap-1.5">
                    {shops
                      .filter((s) => picked.has(s.tenant_id))
                      .map((s) => (
                        <li key={s.tenant_id} className="inline-flex items-center gap-1 rounded-full bg-white py-1 pl-3 pr-1 text-[13px] font-medium shadow-sm dark:bg-white/10">
                          <span className="name-dir">{s.name ?? `#${s.display_id}`}</span>
                          <button
                            type="button"
                            aria-label={t(`Remove ${s.name ?? s.display_id}`, `شيل ${s.name ?? s.display_id}`)}
                            onClick={() =>
                              edit(() =>
                                setPicked((old) => {
                                  const next = new Set(old);
                                  next.delete(s.tenant_id);
                                  return next;
                                }),
                              )
                            }
                            className="grid h-6 w-6 place-items-center rounded-full text-foreground/50 hover:bg-foreground/5 hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
                <label className="relative block">
                  <span className="sr-only">{t("Find a shop", "دور متجر")}</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" aria-hidden />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("Shop name or number", "اسم المتجر أو رقمه")}
                    className="name-dir w-full rounded-xl border border-[var(--card-border)] bg-white py-2 pl-9 pr-3 text-[14px] outline-none focus:border-foreground/40 dark:bg-white/5"
                  />
                </label>
                {found.length > 0 && (
                  <ul className="mt-1.5 overflow-hidden rounded-xl border border-[var(--card-border)] bg-white dark:bg-[#1E1E1E]">
                    {found.map((s) => (
                      <li key={s.tenant_id}>
                        <button
                          type="button"
                          onClick={() =>
                            edit(() => {
                              setPicked((old) => new Set(old).add(s.tenant_id));
                              setQuery("");
                            })
                          }
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] hover:bg-foreground/5"
                        >
                          <span className="name-dir font-medium">{s.name ?? t("No name", "بدون اسم")}</span>
                          <span className="text-foreground/70">#{s.display_id}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {chosen.length > reachable && (
              <p className="name-dir mt-2 text-[13px] text-foreground/70">
                {t(
                  chosen.length - reachable === 1
                    ? "1 shop has no owner login, so it is skipped."
                    : `${shopCount(chosen.length - reachable, t)} have no owner login, so they are skipped.`,
                  `بدون حساب صاحب: ${shopCount(chosen.length - reachable, t)}، فما توصلهم.`,
                )}
              </p>
            )}
          </fieldset>

          <label className="block">
            <span className="mb-2 flex items-center justify-between text-[13px] font-semibold text-foreground/70">
              {t("Words", "الكلام")}
              <span className={cn("tabular-nums font-normal", body.length > MESSAGE_MAX ? "text-[var(--ink-red)]" : "text-foreground/70")}>
                {body.length} / {MESSAGE_MAX}
              </span>
            </span>
            <textarea
              value={body}
              onChange={(e) => edit(() => setBody(e.target.value))}
              rows={5}
              maxLength={MESSAGE_MAX}
              placeholder={t("Short and plain, like a text from a friend.", "قصير وواضح، مثل مسج من صديق.")}
              className="name-dir w-full resize-none rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 text-[15px] leading-relaxed outline-none focus:border-foreground/40 dark:bg-white/5"
            />
          </label>

          <p className="flex flex-wrap items-center gap-2 text-[13px] text-foreground/65">
            <span className="font-semibold text-foreground/80">{t("Shows as", "يطلع")}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-1">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              {t("in the app", "داخل التطبيق")}
            </span>
            +
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-1">
              <Smartphone className="h-3.5 w-3.5" aria-hidden />
              {t("phone alert", "تنبيه بالتلفون")}
            </span>
            <span aria-hidden>·</span>
            <span className="name-dir">{t("never WhatsApp", "مو واتساب")}</span>
          </p>

          {waiting && !sent && (
            <p className="rounded-2xl bg-amber-500/15 px-4 py-2.5 text-[13px] font-semibold text-[var(--ink-amber)]">
              {t(
                `Today's message already went out. The next can go ${formatUntil(nextSendAt, new Date(nowMs), lang)}.`,
                `رسالة اليوم طلعت. الجاية تكدر تطلع ${formatUntil(nextSendAt, new Date(nowMs), lang)}.`,
              )}
            </p>
          )}

          <ol className="space-y-3">
            <li className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-3", testFits ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-400/20 dark:bg-emerald-400/5" : "border-[var(--card-border)]")}>
              <StepDot n={1} done={testFits} />
              <div className="min-w-0 flex-1">
                <p className="name-dir text-[14px] font-semibold">
                  {testFits
                    ? t(`On your phone now (${tested.test_shop.name ?? "your shop"}). Check it.`, `وصلت لتلفونك هسه (${tested.test_shop.name ?? "متجرك"}). شوفها.`)
                    : t("Send it to your own phone first", "دزها لتلفونك أول")}
                </p>
                {!testFits && tested && (
                  <p className="name-dir text-[13px] text-foreground/70">
                    {t("You changed it after the test, so test again.", "غيرت بعد التجربة، جربها مرة ثانية.")}
                  </p>
                )}
              </div>
              <QuietButton disabled={!words || chosen.length === 0 || busy !== null || waiting} onClick={() => void runTest()}>
                {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Smartphone className="h-4 w-4" />}
                {testFits ? t("Again", "مرة ثانية") : t("Send to my phone", "دز لتلفوني")}
              </QuietButton>
            </li>
            <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--card-border)] p-3">
              <StepDot n={2} done={sent !== null} />
              <p className="name-dir min-w-0 flex-1 text-[14px] font-semibold">
                {t("Then to the shops you picked", "وبعدين للمتاجر اللي اخترتها")}
              </p>
              <InkButton disabled={!testFits || busy !== null || waiting || reachable === 0} onClick={() => void runSend()}>
                {busy === "send" ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Send className="h-4 w-4" />}
                {t(`Send to ${shopCount(reachable, t)}`, `دز لـ ${shopCount(reachable, t)}`)}
              </InkButton>
            </li>
          </ol>

          {sent && (
            <p role="status" className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink-green)]">
              <Check className="h-4 w-4" aria-hidden />
              <span className="name-dir">
                {t(
                  `Sent to ${shopCount(sent.reached, t)}${sent.skipped ? `, ${sent.skipped} skipped` : ""}.`,
                  `طلعت لـ ${shopCount(sent.reached, t)}${sent.skipped ? `، تعدينا ${sent.skipped}` : ""}.`,
                )}
              </span>
            </p>
          )}
          {refusal && (
            <p role="alert" className="name-dir text-[13px] text-[var(--ink-red)]">
              {refusal}
            </p>
          )}
        </div>

        <PhonePreview body={body} testShopName={testFits ? tested.test_shop.name : null} />
      </div>
    </Panel>
  );
}

function StepDot({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      className={cn(
        "grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold",
        done ? "bg-emerald-700 text-white" : "bg-foreground/8 text-foreground/70",
      )}
      aria-hidden
    >
      {done ? <Check className="h-4 w-4" /> : n}
    </span>
  );
}
