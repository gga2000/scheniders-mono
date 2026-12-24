"use client";

import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Check, ExternalLink, FileSpreadsheet, ImageIcon, Link2, Loader2, Package, Phone, PhoneCall, Send, ShoppingBag, Truck } from "lucide-react";
import { CountUp, EmptyState, IconTile, ToneChip } from "@/components/shared/kit";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatIQD, formatWhen } from "@/lib/format";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import {
  callClock,
  currentSetupStep,
  SETUP_PRICE_MAX,
  SETUP_PRICE_START,
  SETUP_STEPS,
  setupStepDone,
  storeAddress,
  type SetupFacts,
  type SetupStepKey,
} from "@/lib/shop-setup";
import type { TrialTrack } from "@/lib/trial-tracks";
import { cn } from "@/lib/utils";

/*
 * Set-up calls (admin app round 1, Ali 24 Dec 2026): the shops still to set
 * up on one side, one shop's five steps on the other. Staff read the line,
 * the owner does it on their phone, and the step ticks itself. The views take
 * their data as props, so the preview page can draw them with sample data.
 */

const STEP_WORDS: Record<SetupStepKey, { icon: LucideIcon; en: string; ar: string; short: { en: string; ar: string } }> = {
  products: { icon: Package, en: "Add the products", ar: "نضيف المنتجات", short: { en: "Products", ar: "منتجات" } },
  logo: { icon: ImageIcon, en: "Put the logo", ar: "نحط الشعار", short: { en: "Logo", ar: "شعار" } },
  delivery: { icon: Truck, en: "Delivery prices", ar: "أسعار التوصيل", short: { en: "Delivery prices", ar: "أسعار توصيل" } },
  test_order: { icon: ShoppingBag, en: "Make a test order", ar: "نسوي طلب تجربة", short: { en: "First order", ar: "أول طلب" } },
  store_link: { icon: Link2, en: "Send the store link", ar: "ندز رابط المتجر", short: { en: "Store link", ar: "رابط المتجر" } },
};

const BUTTON =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:opacity-50";
const DARK = cn(BUTTON, "bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E]");
const QUIET = cn(BUTTON, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5");

/* ---------------------------------- queue --------------------------------- */

export function SetupQueue({
  rows,
  now,
  picked,
  onPick,
}: {
  rows: { track: TrialTrack; left: SetupStepKey[] }[];
  now: Date;
  picked: string | null;
  onPick: (shopId: string) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section aria-label={t("Shops to set up", "متاجر للتجهيز")} className="pastel-card flex min-w-0 flex-col overflow-hidden p-0">
      <header className="flex items-center gap-2 border-b border-[var(--card-border)] px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">{t("Shops to set up", "متاجر للتجهيز")}</h2>
        <span className="text-[13px] tabular-nums text-foreground/60">{rows.length}</span>
      </header>
      {rows.length === 0 ? (
        <EmptyState icon={Check} title={t("Every new shop is set up", "كل المتاجر الجديدة جاهزة")}>
          {t("A shop shows here when it signs up, until it has products, a logo, delivery prices and an order.", "المتجر يطلع هنا من يسجل، لحد ما يصير عنده منتجات وشعار وأسعار توصيل وطلب.")}
        </EmptyState>
      ) : (
        <ul className="grid max-h-[calc(100dvh-220px)] grid-cols-1 gap-1 overflow-y-auto p-2">
          {rows.map(({ track, left }) => {
            const name = track.name ?? `#${track.display_id}`;
            const leftWords = left.map((step) => (lang === "ar" ? STEP_WORDS[step].short.ar : STEP_WORDS[step].short.en)).join(" · ");
            const on = track.tenant_id === picked;
            return (
              <li key={track.tenant_id}>
                <button
                  type="button"
                  onClick={() => onPick(track.tenant_id)}
                  aria-current={on ? "true" : undefined}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition-colors", on ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "text-foreground hover:bg-foreground/5")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold" title={name}>{name}</span>
                    <span className="block truncate text-[13px] opacity-65" title={leftWords}>
                      {t("Left:", "باقي:")} {leftWords}
                    </span>
                  </span>
                  <span className="shrink-0 text-[13px] opacity-65">{formatWhen(track.created_at, now, lang)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ----------------------------------- desk --------------------------------- */

export type SetupStepAction = "start" | "link_sent" | "finish";

export interface SetupDeskProps {
  facts: SetupFacts;
  /** The filled WhatsApp message with the store link. */
  linkMessage: string;
  onStep: (step: SetupStepAction) => void;
  onSavePrices: (prices: { baghdad: number; others: number }) => void;
  /** What is being saved, so only its button spins. */
  saving: SetupStepAction | "prices" | null;
}

export function SetupDesk({ facts, linkMessage, onStep, onSavePrices, saving }: SetupDeskProps) {
  const t = useT();
  const done = SETUP_STEPS.filter((step) => setupStepDone(facts, step)).length;
  const current = currentSetupStep(facts);
  const ready = current === null;
  const left = SETUP_STEPS.length - done;
  const name = facts.name ?? `#${facts.display_id ?? ""}`;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <DeskBand facts={facts} name={name} done={done} onStep={onStep} saving={saving} />
      <ol className="grid grid-cols-1 gap-2.5" aria-label={t("Set-up steps", "خطوات التجهيز")}>
        {SETUP_STEPS.map((step, i) => (
          <StepCard key={step} step={step} number={i + 1} done={setupStepDone(facts, step)} current={step === current}>
            <StepBody step={step} facts={facts} linkMessage={linkMessage} onStep={onStep} onSavePrices={onSavePrices} saving={saving} />
          </StepCard>
        ))}
      </ol>
      {facts.call && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-4">
          <p className="text-left [unicode-bidi:plaintext] text-[14px] text-foreground">
            {ready
              ? t("The store is ready to sell.", "المتجر جاهز للبيع.")
              : t(`${left} ${left === 1 ? "step" : "steps"} left. The shop stays on the list until they are done.`, `باقي ${left}. المتجر يبقى بالقائمة لحد ما تكمل.`)}
          </p>
          <button type="button" className={ready ? DARK : QUIET} disabled={saving !== null} onClick={() => onStep("finish")}>
            {saving === "finish" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
            {t("Finish the call", "خلص الاتصال")}
          </button>
        </div>
      )}
    </div>
  );
}

function DeskBand({ facts, name, done, onStep, saving }: { facts: SetupFacts; name: string; done: number; onStep: SetupDeskProps["onStep"]; saving: SetupDeskProps["saving"] }) {
  const t = useT();
  return (
    <section aria-label={name} className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[24px] bg-[#1E1E1E] px-5 py-4 text-white shadow-lg shadow-black/10">
      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[20px] font-semibold" title={name}>{name}</span>
          {facts.display_id !== null && <span className="shrink-0 text-[13px] tabular-nums text-white/60">#{facts.display_id}</span>}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <div className="flex w-full max-w-[220px] gap-1" role="img" aria-label={t(`${done} of ${SETUP_STEPS.length} done`, `${done} من ${SETUP_STEPS.length}`)}>
            {SETUP_STEPS.map((step) => (
              <span key={step} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", setupStepDone(facts, step) ? "bg-[#7fe0a6]" : "bg-white/15")} />
            ))}
          </div>
          <span className="shrink-0 text-[13px] tabular-nums text-white/65">
            <CountUp value={done} format={(n) => String(n)} />/{SETUP_STEPS.length}
          </span>
        </div>
      </div>

      {facts.call ? <CallTimer startedAt={facts.call.started_at} by={facts.call.admin_name} /> : <LastCall at={facts.last_finished_at} />}

      <div className="flex flex-wrap items-center gap-2">
        {facts.owner_phone ? (
          <a href={`tel:${facts.owner_phone}`} className={cn(BUTTON, "border border-white/25 text-white hover:bg-white/10")}>
            <Phone className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">{facts.owner_phone}</span>
          </a>
        ) : (
          <span className="text-[13px] text-white/65">{t("No phone on this shop", "ماكو رقم لهذا المتجر")}</span>
        )}
        {!facts.call && (
          <button type="button" className={cn(BUTTON, "bg-white text-[#1E1E1E] hover:bg-white/90")} disabled={saving !== null} onClick={() => onStep("start")}>
            {saving === "start" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <PhoneCall className="h-4 w-4" aria-hidden="true" />}
            {t("Start the call", "ابدي الاتصال")}
          </button>
        )}
      </div>
    </section>
  );
}

function CallTimer({ startedAt, by }: { startedAt: string; by: string }) {
  const t = useT();
  const tick = useLiveTick(1000);
  return (
    <div>
      <p className="text-[13px] text-white/65">{t(`${by} is on the call`, `${by} على الخط`)}</p>
      <p className="text-[24px] font-semibold leading-tight tabular-nums">{callClock(startedAt, new Date(tick))}</p>
    </div>
  );
}

function LastCall({ at }: { at: string | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const tick = useLiveTick(60_000);
  if (!at) return null;
  const when = formatWhen(at, new Date(tick), lang);
  return <p className="text-[13px] text-white/65">{t(`Last set-up call ${when}`, `آخر اتصال تجهيز ${when}`)}</p>;
}

function StepCard({ step, number, done, current, children }: { step: SetupStepKey; number: number; done: boolean; current: boolean; children: ReactNode }) {
  const t = useT();
  const words = STEP_WORDS[step];
  return (
    <li
      aria-current={current ? "step" : undefined}
      className={cn(
        "rounded-2xl border bg-[var(--card-bg)] px-5 py-4 transition-colors",
        current ? "border-[#1E1E1E] shadow-md shadow-black/5 dark:border-white/60" : "border-[var(--card-border)]",
      )}
    >
      <div className="flex items-start gap-4">
        <IconTile icon={done ? Check : words.icon} tone={done ? "green" : current ? "amber" : "grey"} />
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-3">
          <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className={cn("text-[15px] font-semibold", done ? "text-foreground/65" : "text-foreground")}>
              <span className="tabular-nums text-foreground/45">{number}</span> {t(words.en, words.ar)}
            </h3>
            {done && <ToneChip tone="green">{t("Done", "تم")}</ToneChip>}
          </div>
          {children}
        </div>
      </div>
    </li>
  );
}

/** The line staff read to the owner. */
function Say({ children }: { children: ReactNode }) {
  return <p className="text-left [unicode-bidi:plaintext] max-w-[62ch] text-[14px] leading-relaxed text-foreground/75">{children}</p>;
}

function StepBody({ step, facts, linkMessage, onStep, onSavePrices, saving }: { step: SetupStepKey } & SetupDeskProps) {
  const t = useT();
  const done = setupStepDone(facts, step);

  if (step === "products") {
    return (
      <>
        {done ? (
          <p className="text-[14px] text-foreground/65">{t(`Products in the store: ${facts.products}`, `المنتجات بالمتجر: ${facts.products}`)}</p>
        ) : (
          <Say>
            {t(
              "Ask the owner to open Products, press New product, and add one with a photo and a price. If they have an Excel file, take it on WhatsApp and add it for them.",
              "كله: افتح المنتجات، دوس منتج جديد، وحط صورة وسعر. وإذا عنده ملف إكسل خليه يدزه واتساب وانت ضيفه.",
            )}
          </Say>
        )}
        <div>
          <a href={`/merchants/${facts.tenant_id}/import`} target="_blank" rel="noopener" className={QUIET}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            {t("Add from Excel", "ضيف من إكسل")}
          </a>
        </div>
      </>
    );
  }

  if (step === "logo") {
    if (done) return null;
    return (
      <Say>
        {t(
          "Ask the owner to open Store, then Edit store, and put their logo. No logo yet? The store name is fine for now.",
          "كله: افتح المتجر، بعدين تعديل المتجر، وحط شعارك. ما عنده شعار؟ اسم المتجر يكفي هسه.",
        )}
      </Say>
    );
  }

  if (step === "delivery") {
    if (done) return null;
    return <PriceForm onSave={onSavePrices} saving={saving === "prices"} busy={saving !== null} />;
  }

  if (step === "test_order") {
    if (done) return null;
    return (
      <>
        <Say>
          {t(
            "Open the store together. The owner orders from their own phone like a customer, then sees the order land on their Orders page.",
            "افتحوا المتجر سوة. صاحب المتجر يطلب من تلفونه مثل أي زبون، ويشوف الطلب يوصل بصفحة الطلبات.",
          )}
        </Say>
        {facts.slug && (
          <div>
            <a href={`https://${storeAddress(facts.slug)}`} target="_blank" rel="noopener" className={QUIET}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {t("Open the store", "افتح المتجر")}
            </a>
          </div>
        )}
      </>
    );
  }

  const number = ownerWhatsAppNumber(facts.owner_phone);
  if (!facts.slug) return <Say>{t("This store has no address yet.", "هذا المتجر ما عنده رابط بعد.")}</Say>;
  if (!number) return <Say>{t("The owner's phone is not an Iraqi mobile, so WhatsApp cannot open. Read them the address:", "رقم صاحب المتجر مو موبايل عراقي، فالواتساب ما ينفتح. اقراله الرابط:")} {storeAddress(facts.slug)}</Say>;
  return (
    <>
      <p className="text-left [unicode-bidi:plaintext] max-w-[62ch] whitespace-pre-line rounded-xl bg-foreground/[0.04] px-4 py-3 text-[14px] leading-relaxed text-foreground/80" lang="ar">
        {linkMessage}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={whatsAppChatLink(number, linkMessage)}
          target="_blank"
          rel="noopener"
          className={done ? QUIET : DARK}
          onClick={() => {
            if (facts.call && !done) onStep("link_sent");
          }}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {done ? t("Send it again", "دزه مرة ثانية") : t("Send on WhatsApp", "دز بالواتساب")}
        </a>
        {!facts.call && !done && <span className="text-[13px] text-foreground/65">{t("Start the call first, so this step ticks itself.", "ابدي الاتصال أول حتى الخطوة تنشطب وحدها.")}</span>}
      </div>
    </>
  );
}

const isPrice = (value: string) => /^\d{1,5}$/.test(value) && Number(value) <= SETUP_PRICE_MAX;

function PriceForm({ onSave, saving, busy }: { onSave: SetupDeskProps["onSavePrices"]; saving: boolean; busy: boolean }) {
  const t = useT();
  const [baghdad, setBaghdad] = useState(String(SETUP_PRICE_START));
  const [others, setOthers] = useState(String(SETUP_PRICE_START));
  const ready = isPrice(baghdad) && isPrice(others);
  return (
    <form
      className="grid grid-cols-1 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSave({ baghdad: Number(baghdad), others: Number(others) });
      }}
    >
      <Say>{t("Ask what the customer pays for delivery, type both, and read them back before you save.", "اسأله شكد يدفع الزبون توصيل، اكتب الاثنين، واقراهم عليه قبل ما تحفظ.")}</Say>
      <div className="flex flex-wrap items-end gap-3">
        <PriceBox label={t("Baghdad", "بغداد")} value={baghdad} onChange={setBaghdad} />
        <PriceBox label={t("Everywhere else", "باقي المحافظات")} value={others} onChange={setOthers} />
        <button type="submit" className={DARK} disabled={!ready || busy}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t("Save prices", "احفظ الأسعار")}
        </button>
      </div>
      {!ready && <p className="text-[13px] text-[var(--ink-red)]">{t(`A price is a whole number up to ${formatIQD(SETUP_PRICE_MAX)}.`, `السعر رقم صحيح لحد ${formatIQD(SETUP_PRICE_MAX)}.`)}</p>}
    </form>
  );
}

function PriceBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1 text-[13px] font-semibold text-foreground/80">
      {label}
      <span className="flex h-10 w-[150px] items-center gap-2 rounded-xl border border-[var(--card-border)] px-3 focus-within:border-foreground/40">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))}
          inputMode="numeric"
          className="w-full min-w-0 bg-transparent text-[15px] font-semibold tabular-nums text-foreground outline-none"
        />
        <span className="shrink-0 text-[13px] font-normal text-foreground/60">IQD</span>
      </span>
    </label>
  );
}

/** Nothing picked yet: what the page is for. */
export function SetupDeskEmpty({ lang }: { lang: ConsoleLang }) {
  return (
    <div className="pastel-card">
      <EmptyState icon={PhoneCall} title={lang === "ar" ? "اختار متجر وابدي" : "Pick a shop and start"}>
        {lang === "ar"
          ? "خمس خطوات ويا صاحب المتجر على التلفون: منتجات، شعار، أسعار توصيل، طلب تجربة، ورابط المتجر."
          : "Five steps with the owner on the phone: products, logo, delivery prices, a test order and the store link."}
      </EmptyState>
    </div>
  );
}
