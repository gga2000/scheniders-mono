import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readsRtl } from "@scheniders/sections/helpers/reading";
import { SoftWhatsappLink } from "@scheniders/sections/helpers/soft-commerce";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { S } from "./strings";

/** A basket with nothing to order in it: what happened, and the one thing to do next. */
export function BasketNote({ icon, title, body, locale, link, whatsappHref }: {
  icon: string;
  title: I18nString;
  body: string;
  locale: LocaleCode;
  /** A page of the store to go to. */
  link?: { href: string; label: I18nString };
  /** The shop's chat instead; without a number, the store itself. */
  whatsappHref?: string | null;
}) {
  const page = link ?? { href: "/", label: S.store };
  return (
    <div className="mx-auto max-w-md px-4 py-bk-section text-center text-bk-ink">
      <MaterialIcon name={icon} className="text-5xl text-bk-ink-faint" />
      <h1 className="mt-3 text-balance font-bk-display text-2xl font-black">{resolveI18n(title, locale)}</h1>
      <p className="mb-5 mt-2 text-pretty font-bk-body text-[15px] text-bk-ink-soft">{body}</p>
      {whatsappHref ? (
        <SoftWhatsappLink href={whatsappHref} label={resolveI18n(S.message, locale)} rtl={readsRtl(locale)} />
      ) : (
        <StoreLink
          href={page.href}
          className="flex min-h-[52px] w-full items-center justify-center rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-[15px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
        >
          {resolveI18n(page.label, locale)}
        </StoreLink>
      )}
    </div>
  );
}
