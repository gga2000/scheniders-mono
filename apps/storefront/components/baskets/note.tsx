import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readsRtl } from "@scheniders/sections/helpers/reading";
import { SoftWhatsappLink } from "@scheniders/sections/helpers/soft-commerce";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { S } from "./strings";

/** A basket with nothing to order in it: what happened, and the one thing to do next. */
export function BasketNote({ icon, title, body, locale, voice, link, whatsappHref }: {
  icon: string;
  title: string;
  body: string;
  locale: LocaleCode;
  /** How the shop says the app's own lines. */
  voice: (line: string) => string;
  /** A page of the store to go to. */
  link?: { href: string; label: string };
  /** The shop's chat instead; without a number, the store itself. */
  whatsappHref?: string | null;
}) {
  const page = link ?? { href: "/", label: voice(resolveI18n(S.store, locale)) };
  return (
    <div className="mx-auto max-w-md px-4 py-bk-section text-center text-bk-ink">
      <MaterialIcon name={icon} className="text-5xl text-bk-ink-faint" />
      <h1 className="mt-3 text-balance font-bk-display text-2xl font-black">{title}</h1>
      <p className="mb-5 mt-2 text-pretty font-bk-body text-[15px] text-bk-ink-soft">{body}</p>
      {whatsappHref ? (
        <SoftWhatsappLink href={whatsappHref} label={voice(resolveI18n(S.message, locale))} rtl={readsRtl(locale)} />
      ) : (
        <StoreLink
          href={page.href}
          className="flex min-h-[52px] w-full items-center justify-center rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-[15px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
        >
          {page.label}
        </StoreLink>
      )}
    </div>
  );
}
