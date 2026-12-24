"use client";

import { Eye, Link2, Loader2, Phone, Search, Undo2, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { HeroCell, HeroStrip, TONE, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  deliveredShare,
  governorateName,
  groupTone,
  shortWhen,
  statusWords,
  type CustomerDetail,
  type CustomerOrder,
  type CustomerPhone,
  type CustomerRow,
} from "@/lib/all-stores";
import { ORDERS_AR, countAr, formatCount, formatDay, formatIQD, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ItemNames, PersonTile, ShopBadge, shareShade } from "./parts";

export interface SamePersonPicker {
  query: string;
  onQuery: (query: string) => void;
  /** People the search found, this person left out; null before a search. */
  results: readonly CustomerRow[] | null;
  searching: boolean;
  onJoin: (key: string) => void;
  joining: boolean;
  error: string | null;
}

export interface CustomerWindowViewProps {
  person: CustomerDetail;
  now: Date;
  /** The full numbers once shown, in the order of `person.phones`. */
  revealed: readonly string[] | null;
  revealing: boolean;
  revealError: string | null;
  onReveal: () => void;
  undoing: string | null;
  undoError: string | null;
  onUndo: (linkId: string) => void;
  picker: SamePersonPicker;
  onClose: () => void;
}

/**
 * One person across every shop (build plan package 5, idea 33): who they
 * are, what they spent, every order as a square in time order coloured by
 * how it ended, the spend at each shop as one ribbon, their numbers half
 * hidden with "Show number" (logged), and "Same person" to join two numbers
 * the shops could not, which can be undone.
 */
export function CustomerWindowView(props: CustomerWindowViewProps) {
  const { person, now } = props;
  const t = useT();
  const lang = useConsoleLang();
  const share = deliveredShare(person.delivered, person.refused);
  const ended = person.delivered + person.refused;
  const otherNames = person.names.filter((n) => n !== person.name);
  const place = [person.city, person.gov ? governorateName(person.gov, lang) : null].filter(Boolean);
  const placeLine = place.length === 2 && place[0] === place[1] ? place[0] : place.join(" · ");

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Who */}
      <header className="flex items-start gap-4 border-b border-[var(--card-border)] px-6 py-5">
        <PersonTile name={person.name} tone={person.spent > 0 ? "green" : "grey"} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="name-dir truncate text-2xl font-bold tracking-tight text-foreground" title={person.name ?? undefined}>{person.name ?? t("No name", "بدون اسم")}</h2>
          <p className="mt-1 text-[13px] text-foreground/70">
            {[
              placeLine,
              person.first_at ? t(`ordering since ${formatDay(person.first_at, now, lang)}`, `يطلب من ${formatDay(person.first_at, now, lang)}`) : null,
              person.last_at ? t(`last order ${formatWhen(person.last_at, now, lang)}`, `آخر طلب ${formatWhen(person.last_at, now, lang)}`) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {otherNames.length > 0 && (
            <p className="mt-1 truncate text-xs text-foreground/60" title={otherNames.join("، ")}>
              {t("Also wrote: ", "كتب أيضاً: ")}
              {otherNames.slice(0, 4).join("، ")}
              {otherNames.length > 4 && ` +${otherNames.length - 4}`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={props.onClose}
          className="rounded-xl p-2 text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
          aria-label={t("Close", "سد")}
          title={t("Close", "سد")}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--background)] px-6 py-5">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-5">
            <HeroStrip label={t("This person in numbers", "هذا الشخص بالأرقام")} className="px-5 py-4">
              <HeroCell label={t("Spent, IQD", "صرف، دينار")} value={formatCount(person.spent)} valueTitle={formatIQD(person.spent)} note={t(`at ${person.shops} ${person.shops === 1 ? "shop" : "shops"}`, `بـ ${person.shops} ${person.shops === 1 ? "متجر" : "متاجر"}`)} />
              <HeroCell label={t("Orders", "طلبات")} value={formatCount(person.orders)} note={person.open > 0 ? t(`${person.open} still on the way`, `${person.open} بعدها بالطريق`) : t("none on the way", "ماكو شي بالطريق")} />
              <HeroCell
                label={t("Delivered", "توصّل")}
                value={share === null ? "—" : `${Math.round(share * 100)}%`}
                note={ended > 0 ? t(`${person.delivered} of ${ended}${person.refused > 0 ? ` · ${person.refused} refused` : ""}`, `${person.delivered} من ${ended}${person.refused > 0 ? ` · ${person.refused} رفض` : ""}`) : t("nothing finished yet", "بعد ماكو شي خلص")}
                noteTone={person.refused >= 2 ? "bad" : "plain"}
              />
              <HeroCell label={t("Usual order, IQD", "طلبه المعتاد، دينار")} value={person.usual_order === null ? "—" : formatCount(person.usual_order)} note={t("delivered orders only", "الطلبات اللي توصّلت بس")} />
            </HeroStrip>

            <OrderSquares orders={person.order_list} now={now} />
            <ShopRibbon person={person} now={now} />
            <OrderLines orders={person.order_list} now={now} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-0">
            <Numbers {...props} />
            <SamePerson picker={props.picker} />
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Every order as a square, oldest first: the colour says how it ended. */
function OrderSquares({ orders, now }: { orders: readonly CustomerOrder[]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const oldestFirst = [...orders].sort((a, b) => (a.at < b.at ? -1 : 1));
  const legend = [
    { tone: "green" as const, en: "Delivered", ar: "توصّل" },
    { tone: "red" as const, en: "Refused", ar: "مرفوض" },
    { tone: "violet" as const, en: "With courier", ar: "ويا المندوب" },
    { tone: "blue" as const, en: "New or confirmed", ar: "جديد أو مؤكد" },
    { tone: "amber" as const, en: "No answer or on hold", ar: "ما يرد أو معلّق" },
    { tone: "grey" as const, en: "Cancelled or return", ar: "ملغي أو استرجاع" },
  ];

  return (
    <section aria-label={t("Every order, oldest first", "كل الطلبات، من الأقدم")} className="pastel-card p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">{t("Every order, oldest first", "كل الطلبات، من الأقدم")}</h3>
        <span className="text-xs text-foreground/60">{t("one square per order", "كل مربع طلب")}</span>
      </div>
      <ol className="flex flex-wrap gap-1.5">
        {oldestFirst.map((o) => {
          const tone = o.is_return ? "grey" : groupTone(o.group ?? "");
          return (
            <li
              key={o.id}
              title={`${formatDay(o.at, now, lang)} · ${o.shop.name ?? ""} · ${statusWords(o.status, lang)} · ${formatIQD(o.price)}${o.code ? ` · ${o.code}` : ""}`}
              className={cn(
                "h-6 w-6 rounded-md",
                o.is_return ? "border-2 border-dashed border-foreground/30 bg-transparent" : TONE[tone].solid,
              )}
            >
              <span className="sr-only">
                {formatDay(o.at, now, lang)}, {o.shop.name}, {statusWords(o.status, lang)}, {formatIQD(o.price)}
              </span>
            </li>
          );
        })}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/70" aria-hidden="true">
        {legend.map((l) => (
          <li key={l.tone} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-sm", TONE[l.tone].solid)} />
            {lang === "ar" ? l.ar : l.en}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the person spent at each shop: one ribbon, the biggest shop darkest, then a line per shop. */
function ShopRibbon({ person, now }: { person: CustomerDetail; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const total = person.shop_list.reduce((sum, s) => sum + s.spent, 0);

  return (
    <section aria-label={t("Spend at each shop", "الصرف بكل متجر")} className="pastel-card p-5">
      <h3 className="mb-3 text-[15px] font-semibold text-foreground">{t("Spend at each shop", "الصرف بكل متجر")}</h3>
      {total > 0 ? (
        <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-foreground/[0.06]" role="img" aria-label={person.shop_list.map((s) => `${s.name}: ${formatIQD(s.spent)}`).join(", ")}>
          {person.shop_list.map((s, i) =>
            s.spent > 0 ? <span key={s.id} className={cn("h-3 border-r-2 border-[var(--card-bg)] last:border-r-0", shareShade(i))} style={{ width: `${(s.spent / total) * 100}%` }} /> : null,
          )}
        </div>
      ) : (
        <p className="mb-3 text-[13px] text-foreground/60">{t("No delivered order yet, so nothing spent.", "بعد ماكو طلب توصّل، يعني ما صرف شي.")}</p>
      )}
      <ul className="divide-y divide-[var(--card-border)]">
        {person.shop_list.map((s, i) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 py-2.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", shareShade(i))} aria-hidden="true" />
              <ShopBadge shop={s} />
            </span>
            <span className="text-right text-xs tabular-nums text-foreground/70 [unicode-bidi:plaintext]">
              {t(`${s.orders} order${s.orders === 1 ? "" : "s"} · ${s.delivered} delivered`, `${countAr(s.orders, ORDERS_AR)} · ${s.delivered} توصّل`)}
              {s.refused > 0 && (
                <>
                  {" · "}
                  <bdi className="text-[var(--ink-red)]">{t(`${s.refused} refused`, `${s.refused} رفض`)}</bdi>
                </>
              )}
              {s.last_at && <span className="block text-foreground/60 [unicode-bidi:plaintext]">{t(`last ${formatWhen(s.last_at, now, lang)}`, `آخر مرة ${formatWhen(s.last_at, now, lang)}`)}</span>}
            </span>
            <span className="w-28 text-right text-[15px] font-semibold tabular-nums text-foreground">{formatIQD(s.spent)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every order with its shop on the line, newest first. */
function OrderLines({ orders, now }: { orders: readonly CustomerOrder[]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Orders", "الطلبات")} className="pastel-card p-5">
      <h3 className="mb-2 text-[15px] font-semibold text-foreground">{t("Orders, newest first", "الطلبات، من الأحدث")}</h3>
      <ul className="divide-y divide-[var(--card-border)]">
        {orders.map((o) => {
          const tone = o.is_return ? "grey" : groupTone(o.group ?? "");
          return (
            <li key={o.id} className="grid grid-cols-[104px_minmax(0,160px)_minmax(0,1fr)_auto_120px] items-center gap-3 py-2.5">
              <span className="whitespace-nowrap text-xs text-foreground/70" title={formatDay(o.at, now, lang)}>
                {shortWhen(o.at, now, lang)}
                {o.code && (
                  <span className="block truncate tabular-nums text-foreground/50" lang="en" title={o.code}>
                    {o.code}
                  </span>
                )}
              </span>
              <ShopBadge shop={o.shop} size="xs" showCode={false} />
              <span className="name-dir truncate text-[13px] text-foreground/80" title={o.items.map((i) => i.name).join("، ")}>
                <ItemNames items={o.items} />
              </span>
              <ToneChip tone={tone}>{o.is_return ? t("Return", "استرجاع") : statusWords(o.status, lang)}</ToneChip>
              <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">{formatIQD(o.price)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const HOW: Readonly<Record<CustomerPhone["how"], { en: string; ar: string }>> = {
  main: { en: "Their number", ar: "رقمه" },
  order: { en: "Second number on an order", ar: "رقم ثاني على طلب" },
  link: { en: "Joined by hand", ar: "انربط باليد" },
};

function Numbers(props: CustomerWindowViewProps) {
  const t = useT();
  const lang = useConsoleLang();
  const { person, revealed } = props;
  return (
    <section aria-label={t("Numbers", "الأرقام")} className="pastel-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">{t("Numbers", "الأرقام")}</h3>
        {!revealed && (
          <button
            type="button"
            onClick={props.onReveal}
            disabled={props.revealing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-foreground/[0.04] disabled:opacity-60"
            title={t("Shows the full numbers. Written in the staff log.", "يطلّع الأرقام كاملة. ينكتب بسجل الموظفين.")}
          >
            {props.revealing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            {t("Show numbers", "اظهر الأرقام")}
          </button>
        )}
      </div>
      <ul className="space-y-2.5">
        {person.phones.map((p, i) => (
          <li key={p.id} className="flex items-start gap-2.5">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-foreground/50" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold tabular-nums text-foreground" lang="en">
                {revealed?.[i] ?? p.masked}
              </p>
              <p className="text-xs text-foreground/60">
                {lang === "ar" ? HOW[p.how].ar : HOW[p.how].en}
                {p.link && ` · ${formatDay(p.link.at, props.now, lang)}${p.link.by ? ` · ${p.link.by}` : ""}`}
              </p>
            </div>
            {p.link && (
              <button
                type="button"
                onClick={() => p.link && props.onUndo(p.link.id)}
                disabled={props.undoing === p.link.id}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-foreground/70 hover:bg-foreground/5 hover:text-foreground disabled:opacity-60"
                title={t("Split them again", "افصلهم مرة ثانية")}
              >
                {props.undoing === p.link.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />}
                {t("Undo", "تراجع")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {props.revealError && <p role="alert" className="mt-3 text-xs text-[var(--ink-red)]">{props.revealError}</p>}
      {props.undoError && <p role="alert" className="mt-3 text-xs text-[var(--ink-red)]">{props.undoError}</p>}
      {revealed && <p className="mt-3 text-xs text-foreground/60">{t("Shown to you and written in the staff log.", "انعرضت إلك وانكتبت بسجل الموظفين.")}</p>}
    </section>
  );
}

/** "Same person": find the other number's person and join the two; undone from Numbers. */
function SamePerson({ picker }: { picker: SamePersonPicker }) {
  const t = useT();
  const [confirm, setConfirm] = useState<CustomerRow | null>(null);
  // A number is searched from its 4th digit on: before that nothing was looked for.
  const typed = picker.query.replace(/[\s+-]/g, "");
  const tooShort = /^\p{Nd}{1,3}$/u.test(typed);
  return (
    <section aria-label={t("Same person", "نفس الشخص")} className="pastel-card p-5">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <UserPlus className="h-4 w-4 text-foreground/60" aria-hidden="true" />
        {t("Same person?", "نفس الشخص؟")}
      </h3>
      <p className="mt-1 text-xs text-foreground/70">
        {t(
          "If another number in the list is this person, join them. Their orders and spend add up here. You can undo it.",
          "إذا رقم ثاني بالقائمة هو نفس الشخص، اربطهم. طلباته وصرفه تنجمع هنا. تكدر تتراجع.",
        )}
      </p>
      <label className="relative mt-3 flex items-center">
        <span className="sr-only">{t("Find the other number", "دوّر الرقم الثاني")}</span>
        <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-foreground/50" aria-hidden="true" />
        <input
          type="search"
          value={picker.query}
          onChange={(event) => {
            setConfirm(null);
            picker.onQuery(event.target.value);
          }}
          placeholder={t("Name or 4+ digits", "اسم أو 4 أرقام أو أكثر")}
          className="h-9 w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] pl-8 pr-2 text-sm text-foreground placeholder:text-foreground/50 focus:outline-none focus:ring-2 focus:ring-foreground/20"
        />
      </label>
      {tooShort && <p className="mt-2 text-xs text-foreground/70">{t("Type 4 digits or more.", "اكتب 4 أرقام أو أكثر.")}</p>}
      {picker.searching && !tooShort && <Loader2 className="mx-auto mt-3 h-4 w-4 animate-spin text-foreground/50" aria-label={t("Searching", "دا ندوّر")} />}
      {picker.results && !picker.searching && !tooShort && (
        <ul className="mt-2 space-y-1">
          {picker.results.length === 0 && <li className="py-2 text-xs text-foreground/60">{t("Nobody found.", "ما لكينا أحد.")}</li>}
          {picker.results.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => setConfirm(r)}
                aria-pressed={confirm?.key === r.key}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-foreground/[0.04]",
                  confirm?.key === r.key && "bg-foreground/[0.06]",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block name-dir truncate text-[13px] font-semibold text-foreground" title={r.name ?? undefined}>{r.name ?? t("No name", "بدون اسم")}</span>
                  <span className="block truncate text-xs tabular-nums text-foreground/60" lang="en" title={`${r.phone ?? ""} · ${r.orders}`}>
                    {r.phone} · <bdi>{t(`${r.orders} order${r.orders === 1 ? "" : "s"}`, countAr(r.orders, ORDERS_AR))}</bdi>
                  </span>
                </span>
                {r.shop_list[0] && <ShopBadge shop={r.shop_list[0]} size="xs" showCode={false} showName={false} />}
              </button>
              {confirm?.key === r.key && (
                <div className="mb-2 mt-1 rounded-xl border border-[var(--card-border)] bg-foreground/[0.03] p-3">
                  <p className="text-xs text-foreground/80">
                    {t(`Join ${r.name ?? r.phone} with this person?`, `تربط ${r.name ?? r.phone} ويا هذا الشخص؟`)}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => picker.onJoin(r.key)}
                      disabled={picker.joining}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E1E1E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2D2D2D] disabled:opacity-60 dark:bg-white dark:text-[#1E1E1E]"
                    >
                      {picker.joining ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      {t("Same person", "نفس الشخص")}
                    </button>
                    <button type="button" onClick={() => setConfirm(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-foreground/70 hover:bg-foreground/5">
                      {t("Cancel", "إلغاء")}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {picker.error && <p role="alert" className="mt-2 text-xs text-[var(--ink-red)]">{picker.error}</p>}
    </section>
  );
}
