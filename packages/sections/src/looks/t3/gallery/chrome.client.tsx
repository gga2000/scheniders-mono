"use client";

// Gallery's header and footer: a name over the door, and at the way out the
// same name as wide as the wall.

import { WhatsAppIcon } from "../../../helpers/primitives";
import { cn, PRESSABLE } from "../../../helpers/utils";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import {
  CartButton,
  FooterFinePrint,
  FooterLinks,
  FooterNewsletter,
  FooterSocials,
  MenuButton,
  NavRow,
  SearchButton,
  Wordmark,
  useFooterFacts,
  useLookHeader,
} from "../chrome.client";
import { say } from "../shared";
import { baseSkin } from "../skin";

const SKIN = `${baseSkin("0")}
[data-store-root] :is(input,select,textarea){border-radius:0!important}
[data-store-root] [data-section-type=promo_bar]{border:0}
`;

export function GalleryHeader(p: LookHeaderProps) {
  const h = useLookHeader(p);
  return (
    <header className={cn("z-40 w-full text-bk-ink", h.isHome ? "absolute inset-x-0 top-0" : "relative bg-bk-surface")}>
      <style href="bk-t3_gallery" precedence="bk-sections">{SKIN}</style>
      <div className={cn("relative z-20 mx-auto flex h-16 items-center gap-1 px-4 lg:h-24 lg:px-10", h.rtl && "[direction:rtl]")}>
        <Wordmark h={h} logoClassName="rounded-none" className="text-3xl font-bold [direction:ltr] lg:text-4xl" />
        <NavRow h={h} className="mx-auto [direction:ltr]" />
        <div className="ms-auto flex items-center lg:ms-0">
          {p.props.show_search && <SearchButton locale={h.locale} />}
          {p.props.show_cart && <CartButton locale={h.locale} badgeClassName="rounded-none" />}
          <MenuButton h={h} className="lg:hidden" />
        </div>
      </div>
      {h.drawer}
    </header>
  );
}

export function GalleryFooter(p: LookFooterProps) {
  const f = useFooterFacts(p);
  return (
    <footer className="overflow-hidden bg-bk-secondary text-bk-ink">
      <div className={cn("mx-auto max-w-6xl px-5 pt-16 lg:px-8 lg:pt-24", f.rtl ? "text-right" : "text-left")}>
        <div className={cn("grid gap-10 lg:grid-cols-[1.2fr_1fr]", f.rtl && "[direction:rtl]")}>
          <div className="flex flex-col items-start gap-6">
            {f.tagline && <p className="max-w-sm font-bk-display text-2xl leading-relaxed text-balance">{f.tagline}</p>}
            {f.waHref && (
              <a href={f.waHref} target="_blank" rel="noopener noreferrer" className={cn("flex min-h-12 items-center gap-2.5 bg-bk-primary px-6 font-bold text-bk-on-primary", PRESSABLE)}>
                <WhatsAppIcon className="h-5 w-5" />
                {say(f.locale, "احچي ويانا واتساب", "Talk to us on WhatsApp")}
              </a>
            )}
            {f.phoneHref && <a href={f.phoneHref} className="flex min-h-11 items-center text-lg tabular-nums"><bdi>{f.phoneText}</bdi></a>}
            <FooterSocials f={{ ...f, rtl: false }} linkClassName="rounded-none" />
          </div>
          <FooterLinks f={{ ...f, rtl: false }} className="grid grid-cols-2 content-start gap-x-8" linkClassName="border-b border-current/15 opacity-90 hover:opacity-100" />
        </div>
        <FooterNewsletter {...p} />
        <FooterFinePrint f={f} className="mt-12" />
      </div>
      <p aria-hidden="true" translate="no" className="-mb-[0.18em] mt-6 whitespace-nowrap text-center font-bk-display text-[min(38vw,24rem)] font-bold leading-[1.3] text-bk-ink/10">
        {f.wordmark}
      </p>
    </footer>
  );
}
