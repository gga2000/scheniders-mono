"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { ArrowUpRight, Eye, MessagesSquare, ReceiptText, RotateCw, Wallet } from "lucide-react";
import { CountUp, StripCard, TONE } from "@/components/shared/kit";
import { daysAr, formatCount, formatDay, formatIQD, formatWhen } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { ownerTone, seenDays, waitTone, walletTone, type FactTone, type WindowFacts } from "@/lib/shop-window-facts";
import { stopDay, stopTone, type ShopStop } from "@/lib/shop-stop";
import { cn } from "@/lib/utils";

/** A clock that moves every `everyMs`, for "waiting 12 min" and the take-back ring. */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

export interface ShortCharge {
  days: number;
  short: number;
}

export type FactsRead = { state: "loading" } | { state: "failed"; onRetry: () => void; retrying: boolean } | { state: "ready"; facts: WindowFacts };

/**
 * The four facts under the band (admin app package 3, idea 8): the day the
 * shop stops for money (or how long its wallet lasts where no charge comes), when the owner was last seen, a
 * receipt waiting and an open chat. Grey while all is well; a fact takes
 * colour only when someone should act on it. The receipt and the chat open
 * their own page in a new tab, so the list behind the window stays put.
 */
export function ShopWindowFacts({
  read,
  now,
  stop = null,
  shortCharge = null,
}: {
  read: FactsRead;
  now: Date;
  /** The day the shop stops (lib/shop-stop); null when its facts are not read. */
  stop?: ShopStop | null;
  /** Without `stop`: the next plan charge, when the wallet does not cover it: days until it, and what lacks. */
  shortCharge?: ShortCharge | null;
}) {
  const t = useT();
  if (read.state === "loading") {
    return (
      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4" aria-busy="true" aria-label={t("Loading the shop's facts", "دا نجيب معلومات المتجر")}>
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="h-[104px] animate-pulse rounded-3xl bg-foreground/[0.05] motion-reduce:animate-none" />
        ))}
      </div>
    );
  }
  if (read.state === "failed") {
    return (
      <div className="flex items-center gap-3 rounded-3xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3" role="alert">
        <p className="min-w-0 flex-1 text-[13px] text-foreground/75">
          {t("Could not load the wallet days, owner, receipt and chat facts.", "ما كدرنا نجيب أيام المحفظة وصاحب المتجر والوصل والمحادثة.")}
        </p>
        <button
          type="button"
          onClick={read.onRetry}
          disabled={read.retrying}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-foreground/[0.06] px-3 text-[13px] font-semibold text-foreground hover:bg-foreground/10 disabled:cursor-wait disabled:opacity-60"
        >
          <RotateCw className={cn("h-3.5 w-3.5", read.retrying && "animate-spin motion-reduce:animate-none")} aria-hidden />
          {t("Try again", "حاول مرة ثانية")}
        </button>
      </div>
    );
  }
  const { facts } = read;
  return (
    <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4" data-testid="shop-window-four-facts">
      {stop && stop.kind !== "none" ? (
        <StopFact stop={stop} wallet={facts.wallet} />
      ) : (
        <WalletFact wallet={facts.wallet} shortCharge={shortCharge} />
      )}
      <OwnerFact owner={facts.owner} now={now} />
      <ReceiptFact receipt={facts.receipt} now={now} />
      <ChatFact chat={facts.chat} now={now} />
    </div>
  );
}

/** One fact: what it is, the answer, the line under it, and a small picture or the step on the right. */
function Fact({
  tone,
  icon: Icon,
  label,
  value,
  valueText,
  under,
  picture,
  href,
  hrefLabel,
  testId,
}: {
  tone: FactTone;
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  /** The value as words, for its hover title when it is cut. */
  valueText: string;
  under: string;
  picture?: ReactNode;
  href?: string;
  hrefLabel?: string;
  testId: string;
}) {
  const body = (
    <StripCard tone={tone} as="div" className="h-full rounded-[18px]" innerClassName="flex-col items-stretch gap-1 px-3.5 py-3">
      <div className="flex items-center gap-1.5">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", tone === "grey" ? "text-foreground/60" : TONE[tone].ink)} aria-hidden />
        <span className="truncate text-[13px] font-semibold text-foreground/70" title={label}>
          {label}
        </span>
        {href && hrefLabel && (
          <span className={cn("ml-auto inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold", tone === "grey" ? "text-foreground/70" : TONE[tone].ink)}>
            {hrefLabel}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        )}
      </div>
      <div className="flex min-h-[34px] items-end justify-between gap-2">
        <span
          title={valueText}
          className={cn("name-dir min-w-0 truncate text-[22px] font-bold leading-tight tracking-tight tabular-nums", tone === "grey" ? "text-foreground" : TONE[tone].ink)}
        >
          {value}
        </span>
        {picture}
      </div>
      <p className="truncate text-[13px] text-foreground/70" title={under}>
        {under}
      </p>
    </StripCard>
  );
  if (!href) return <div data-testid={testId} data-tone={tone}>{body}</div>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      data-tone={tone}
      className="block rounded-[18px] outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-foreground/40 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {body}
    </a>
  );
}

/**
 * The day the shop stops for money, and what it lacks; a shop whose wallet
 * pays the next charge says so and promises nothing after it. The sum is in
 * the money card under the tabs.
 */
function StopFact({ stop, wallet }: { stop: Exclude<ShopStop, { kind: "none" }>; wallet: WindowFacts["wallet"] }) {
  const t = useT();
  const lang = useConsoleLang();
  const near = stopTone(stop);
  const tone: FactTone = near === "plain" ? "grey" : near;
  const day = stopDay(stop, lang);
  const covers = stop.kind === "covers";
  const value = covers ? t("Covered", "مغطّى") : stop.daysUntil === 0 ? t("Today", "اليوم") : day;
  const under = covers
    ? t(`${day}, ${formatCount(stop.left)} left after`, `${day}، يبقى ${formatCount(stop.left)}`)
    : stop.reason === "renewal_off"
      ? t("renewal is off", "التجديد مطفي")
      : stop.reason === "paused"
        ? t("paused, not charged", "متوقف مؤقتاً، ما ينسحب")
        : t(`short by ${formatIQD(stop.short)}`, `ناقصه ${formatIQD(stop.short)}`);
  return (
    <Fact
      testId="fact-wallet"
      tone={tone}
      icon={Wallet}
      label={covers ? t("Next plan charge", "سحب الباقة الجاي") : t("Shop stops", "المتجر يوكف")}
      value={value}
      valueText={value}
      under={under}
      picture={wallet.state === "ok" && wallet.by_day.some((fees) => fees > 0) ? <FeeBars byDay={wallet.by_day} tone={tone} /> : undefined}
    />
  );
}

function WalletFact({ wallet, shortCharge }: { wallet: WindowFacts["wallet"]; shortCharge: ShortCharge | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const daysText = (n: number) => (lang === "ar" ? daysAr(n) : `${formatCount(n)} ${n === 1 ? "day" : "days"}`);
  // A plan charge the wallet cannot pay ends it before the order fees do, as the band above says.
  const chargeFirst = shortCharge && wallet.state !== "no_wallet" && (wallet.days_left === null || shortCharge.days < wallet.days_left) ? shortCharge : null;
  const tone = chargeFirst && walletTone(wallet) === "grey" ? "amber" : walletTone(wallet);
  const balance = t(`Balance ${formatIQD(wallet.balance_iqd)}`, `الرصيد ${formatIQD(wallet.balance_iqd)}`);
  let value: ReactNode;
  let valueText: string;
  let under: string;
  switch (wallet.state) {
    case "no_wallet":
      value = valueText = t("No wallet", "ماكو محفظة");
      under = t("This shop has no wallet yet.", "هذا المتجر ما عنده محفظة بعد.");
      break;
    case "too_early":
      value = valueText = wallet.first_fee_at ? t("Too early", "بعد وكت") : t("No fees yet", "ماكو رسوم بعد");
      under = wallet.first_fee_at
        ? t(
            `Fees began ${formatDay(wallet.first_fee_at)}; days show after 3 days of fees.`,
            `الرسوم بدت ${formatDay(wallet.first_fee_at, new Date(), "ar")}؛ الأيام تبين بعد 3 أيام رسوم.`,
          )
        : `${balance} · ${t("no order fees so far", "ماكو رسوم طلبات لهسه")}`;
      break;
    case "no_fees":
      value = valueText = t("No fees", "بلا رسوم");
      under = `${balance} · ${t("no fees in 14 days", "ماكو رسوم بـ 14 يوم")}`;
      break;
    case "ok": {
      const days = wallet.days_left ?? 0;
      value = <CountUp value={days} format={daysText} />;
      valueText = daysText(days);
      under = t(
        `order fees only, ${formatCount(wallet.daily_iqd ?? 0)} IQD a day`,
        `رسوم الطلبات بس، ${formatCount(wallet.daily_iqd ?? 0)} IQD باليوم`,
      );
      break;
    }
  }
  if (chargeFirst) {
    value = valueText = chargeFirst.days === 0 ? t("Today", "اليوم") : daysText(chargeFirst.days);
    under = t(`plan charge short by ${formatCount(chargeFirst.short)}`, `سحب الباقة ناقصه ${formatCount(chargeFirst.short)}`);
  }
  return (
    <Fact
      testId="fact-wallet"
      tone={tone}
      icon={Wallet}
      label={t("Wallet lasts", "المحفظة تكفي")}
      value={value}
      valueText={valueText}
      under={under}
      picture={wallet.state === "ok" && wallet.by_day.some((fees) => fees > 0) ? <FeeBars byDay={wallet.by_day} tone={tone} /> : undefined}
    />
  );
}

/** 14 days of fees, oldest first, as thin bars: is the shop speeding up or slowing down. */
function FeeBars({ byDay, tone }: { byDay: readonly number[]; tone: FactTone }) {
  const t = useT();
  const top = Math.max(1, ...byDay);
  return (
    <span className="flex h-7 shrink-0 items-end gap-[2px]" role="img" aria-label={t("Fees on each of the last 14 days", "الرسوم بكل يوم من آخر 14 يوم")}>
      {byDay.map((fees, i) => (
        <span
          key={i}
          className={cn("w-[3px] rounded-full", fees > 0 ? (tone === "grey" ? "bg-foreground/35" : TONE[tone].solid) : "bg-foreground/10")}
          style={{ height: `${Math.max(12, Math.round((fees / top) * 100))}%` }}
        />
      ))}
    </span>
  );
}

function OwnerFact({ owner, now }: { owner: WindowFacts["owner"]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!owner.user_id) {
    return (
      <Fact
        testId="fact-owner"
        tone="amber"
        icon={Eye}
        label={t("Owner last seen", "صاحب المتجر آخر مرة")}
        value={t("No owner", "ماكو صاحب")}
        valueText={t("No owner", "ماكو صاحب")}
        under={t("No owner login on this shop.", "ماكو حساب دخول لصاحب هذا المتجر.")}
      />
    );
  }
  const days = seenDays(owner.active_days);
  const seen = owner.last_seen_at ? seenAgo(owner.last_seen_at, now, lang) : t("Never", "أبداً");
  return (
    <Fact
      testId="fact-owner"
      tone={ownerTone(owner.last_seen_at, now)}
      icon={Eye}
      label={t("Owner last seen", "صاحب المتجر آخر مرة")}
      value={seen}
      valueText={seen}
      under={t(`in the app ${days} of the last 7 days`, `فتح التطبيق ${days} من آخر 7 أيام`)}
      picture={<SeenDots days={owner.active_days} />}
    />
  );
}

/** The last 7 days, oldest first: a filled dot for a day the shop's people opened the app. */
function SeenDots({ days }: { days: readonly boolean[] }) {
  const t = useT();
  return (
    <span className="flex shrink-0 items-center gap-[3px] pb-1" role="img" aria-label={t("Days seen this week", "الأيام اللي انشاف بيها هالأسبوع")}>
      {days.map((seen, i) => (
        <span key={i} className={cn("h-2 w-2 rounded-full", seen ? "bg-foreground/60" : "border border-foreground/25")} />
      ))}
    </span>
  );
}

function ReceiptFact({ receipt, now }: { receipt: WindowFacts["receipt"]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!receipt) {
    return (
      <Fact
        testId="fact-receipt"
        tone="grey"
        icon={ReceiptText}
        label={t("Receipt waiting", "وصل ينتظر")}
        value={t("None", "ماكو")}
        valueText={t("None", "ماكو")}
        under={t("No receipt to check.", "ماكو وصل للتدقيق.")}
      />
    );
  }
  const more = receipt.waiting > 1 ? t(` · ${receipt.waiting} waiting`, ` · ${receipt.waiting} ينتظرون`) : "";
  return (
    <Fact
      testId="fact-receipt"
      tone={waitTone(receipt.sent_at, now)}
      icon={ReceiptText}
      label={t("Receipt waiting", "وصل ينتظر")}
      value={<CountUp value={receipt.amount_iqd} format={formatCount} />}
      valueText={formatIQD(receipt.amount_iqd)}
      under={`IQD · ${t(`sent ${formatWhen(receipt.sent_at, now)}`, `انبعث ${formatWhen(receipt.sent_at, now, lang)}`)}${more}`}
      href="/payments"
      hrefLabel={t("Check it", "دقّقه")}
    />
  );
}

function ChatFact({ chat, now }: { chat: WindowFacts["chat"]; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  if (!chat) {
    return (
      <Fact
        testId="fact-chat"
        tone="grey"
        icon={MessagesSquare}
        label={t("Open chat", "محادثة مفتوحة")}
        value={t("None", "ماكو")}
        valueText={t("None", "ماكو")}
        under={t("No support chat open.", "ماكو محادثة دعم مفتوحة.")}
      />
    );
  }
  const onUs = chat.last_from === "merchant";
  const wait = chat.waiting_since
    ? onUs
      ? t(`waiting ${formatWhen(chat.waiting_since, now).replace(/ ago$/, "")}`, `ينتظر من ${formatWhen(chat.waiting_since, now, lang).replace(/^قبل /, "")}`)
      : t("waiting on the shop", "ننتظر المتجر")
    : t("waiting on the shop", "ننتظر المتجر");
  const preview = chat.preview?.trim();
  return (
    <Fact
      testId="fact-chat"
      tone={onUs ? waitTone(chat.waiting_since, now) : "grey"}
      icon={MessagesSquare}
      label={t("Open chat", "محادثة مفتوحة")}
      value={formatCount(chat.open)}
      valueText={t(`${chat.open} open`, `${chat.open} مفتوحة`)}
      under={preview ? `${wait} · ${preview}` : wait}
      href={`/support?case=${chat.id}`}
      hrefLabel={onUs ? t("Reply", "رد") : t("Open", "افتح")}
    />
  );
}

/** "12 min ago", "5 h ago", then "2 days ago": short enough for the tile at any age. */
function seenAgo(at: string, now: Date, lang: "en" | "ar"): string {
  const days = Math.floor((now.getTime() - Date.parse(at)) / 86_400_000);
  if (days < 1) return formatWhen(at, now, lang);
  if (lang === "ar") return `قبل ${daysAr(days)}`;
  return days === 1 ? "1 day ago" : `${formatCount(days)} days ago`;
}
