"use client";

import Link from "next/link";
import { Bell, BellOff, Loader2, MessageCircle, Phone, Store } from "lucide-react";
import { toast } from "sonner";
import { getMerchantCode } from "@scheniders/shared";
import { BUSINESS_TYPE_LABELS } from "@scheniders/shared/business-type-labels";
import { LoadError } from "@/components/shared/load-error";
import { useSignups } from "@/hooks/use-signups";
import { useSupportPush } from "@/hooks/use-support-push";
import { ConsoleLangProvider, inLang, useMerchantsLang, type ConsoleLang } from "@/lib/console-lang";
import { formatAgo, formatCount } from "@/lib/format";
import { ownerDialLink, ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import type { SignupShop } from "@/lib/signups";

const RED = "#d91f36";
const INK = "#1d1715";
const PAPER = "#f5efe4";
const CARD = "#fffdf8";

const DOOR: Record<string, { en: string; ar: string }> = {
  ad: { en: "From an ad", ar: "من إعلان" },
  link: { en: "From a link", ar: "من رابط" },
  direct: { en: "Came directly", ar: "دخل مباشرة" },
};

const TRADES: Readonly<Record<string, { ar: string; en: string }>> = BUSINESS_TYPE_LABELS;

function tradeWords(types: SignupShop["business_types"], lang: ConsoleLang): string {
  return (types ?? [])
    .map((id) => TRADES[id]?.[lang])
    .filter(Boolean)
    .join(lang === "ar" ? "، " : ", ");
}

/** The switch for alerts on this phone, saying what it will do. */
function AlertsCard({ lang }: { lang: ConsoleLang }) {
  const { state, busy, turnOn, turnOff } = useSupportPush();
  const t = (en: string, ar: string) => inLang(lang, en, ar);

  if (state === "checking") return <div className="h-14" />;

  if (state === "unsupported" || state === "blocked") {
    return (
      <p className="rounded-xl bg-white/15 px-4 py-3 text-sm text-white">
        {state === "blocked"
          ? t(
              "Notifications are blocked. Allow them in the phone's settings for Fermi Admin.",
              "الإشعارات مسدودة. اسمح بيها من إعدادات التلفون لتطبيق Fermi Admin.",
            )
          : t("This phone cannot get alerts here. Open this page in the Fermi Admin app.", "هذا التلفون ما يستلم تنبيهات هنا. افتح الصفحة من تطبيق Fermi Admin.")}
      </p>
    );
  }

  const on = state === "on";
  const failed = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : t("Could not change alerts.", "ما كدرنا نغيّر التنبيهات."));
  const press = () =>
    on
      ? turnOff().then(() => toast.success(t("Alerts off on this phone.", "التنبيهات انطفت على هذا التلفون.")), failed)
      : turnOn().then((now) => {
          if (now) toast.success(t("Alerts on. A new shop will ring this phone.", "التنبيهات شغّالة. أي متجر جديد يرن هذا التلفون."));
        }, failed);

  return (
    <button
      type="button"
      onClick={press}
      disabled={busy}
      className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-bold disabled:opacity-60"
      style={on ? { background: "rgba(255,255,255,.15)", color: "#fff" } : { background: "#fff", color: INK }}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : on ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
      {on ? t("Alerts are on. Tap to turn off", "التنبيهات شغّالة. دوس حتى تطفيها") : t("Turn on alerts for this phone", "شغّل التنبيهات على هذا التلفون")}
    </button>
  );
}

function ShopCard({ shop, lang }: { shop: SignupShop; lang: ConsoleLang }) {
  const t = (en: string, ar: string) => inLang(lang, en, ar);
  const code = getMerchantCode(shop);
  const dial = ownerDialLink(shop.contact_phone);
  const whatsApp = ownerWhatsAppNumber(shop.contact_phone);
  const door = shop.signup_source ? DOOR[shop.signup_source] : undefined;
  const facts = [tradeWords(shop.business_types, lang), shop.city, door?.[lang]].filter(Boolean).join(" · ");
  const action = "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold";

  return (
    <li className="rounded-xl p-4" style={{ background: CARD }}>
      <Link href={`/merchants?shop=${code}`} className="block">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-bold" style={{ color: INK }}>
            <bdi>{shop.business_name}</bdi>
          </h2>
          <span className="shrink-0 text-xs font-semibold" style={{ color: RED }}>
            {formatAgo(shop.created_at, new Date(), lang)}
          </span>
        </div>
        <p className="mt-1 text-sm text-[#6b625d]">
          <bdi dir="ltr">#{code}</bdi>
          {facts ? ` · ${facts}` : ""}
        </p>
      </Link>
      {dial || whatsApp ? (
        <div className="mt-3 flex gap-2">
          {dial ? (
            <a href={dial} className={`${action} text-white`} style={{ background: INK }}>
              <Phone className="h-4 w-4" />
              {t("Call", "اتصل")}
            </a>
          ) : null}
          {whatsApp ? (
            <a href={`https://wa.me/${whatsApp}`} target="_blank" rel="noreferrer" className={`${action} border`} style={{ borderColor: INK, color: INK }}>
              <MessageCircle className="h-4 w-4" />
              {t("WhatsApp", "واتساب")}
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** New shops, newest first, and the alerts switch (the phone app's first page). */
export function SignupsView() {
  const [lang, setLang] = useMerchantsLang();
  const { data, error, isPending, isFetching, refetch } = useSignups();
  const t = (en: string, ar: string) => inLang(lang, en, ar);

  return (
    <ConsoleLangProvider lang={lang}>
      <main lang={lang} className="min-h-dvh pb-10" style={{ background: PAPER }}>
        <header className="rounded-b-[32px] px-5 pb-6 pt-5 text-white" style={{ background: RED }}>
          <div className="mx-auto max-w-md">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Store className="h-4 w-4" />
                Fermi Admin
              </p>
              <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="min-h-11 px-2 text-sm font-semibold">
                {lang === "ar" ? "English" : "عربي"}
              </button>
            </div>
            <p className="mt-2 text-7xl font-extrabold leading-none tabular-nums">{data ? formatCount(data.today) : "–"}</p>
            <p className="mt-2 text-lg font-bold">{t("new shops today", "متاجر جديدة اليوم")}</p>
            {data ? (
              <p className="text-sm text-white/85">
                {t(`${formatCount(data.week)} in the last 7 days`, `${formatCount(data.week)} بآخر 7 أيام`)}
              </p>
            ) : null}
            <div className="mt-5">
              <AlertsCard lang={lang} />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-md px-4 pt-4">
          {error && !data ? (
            <LoadError what={t("the sign-ups", "المتاجر الجديدة")} shows="list" error={error} onRetry={() => void refetch()} retrying={isFetching} />
          ) : isPending ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin" style={{ color: RED }} />
            </div>
          ) : data && data.shops.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#6b625d]">{t("No shops yet.", "بعد ماكو متاجر.")}</p>
          ) : (
            <ul className="space-y-3">
              {data?.shops.map((shop) => <ShopCard key={shop.id} shop={shop} lang={lang} />)}
            </ul>
          )}
          <Link href="/" className="mt-6 flex min-h-11 items-center justify-center text-sm font-semibold underline" style={{ color: INK }}>
            {t("Open the full admin app", "افتح تطبيق الإدارة كامل")}
          </Link>
        </div>
      </main>
    </ConsoleLangProvider>
  );
}
